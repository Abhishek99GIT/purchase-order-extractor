"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/query-keys";
import type { PoFilters, PoStatus, PurchaseOrder, UpdatePoInput } from "@/lib/api/types";

/** Statuses where the server is still working, so the UI should poll for changes. */
export const IN_PROGRESS: readonly PoStatus[] = ["QUEUED", "PROCESSING", "WAITING_QUOTA"];

export function usePoList(filters: PoFilters & { page: number; pageSize: number }) {
  return useQuery({
    queryKey: queryKeys.pos.list(filters),
    queryFn: () => api.listPos(filters),
    placeholderData: keepPreviousData,
    // Keep the list fresh while anything is being extracted.
    refetchInterval: (q) => (q.state.data?.items.some((p) => IN_PROGRESS.includes(p.status)) ? 4000 : false),
  });
}

export function usePoYears() {
  return useQuery({ queryKey: queryKeys.pos.years(), queryFn: api.years, staleTime: 60_000 });
}

export function usePo(id: string) {
  return useQuery({
    queryKey: queryKeys.pos.detail(id),
    queryFn: () => api.getPo(id),
    refetchInterval: (q) => (q.state.data && IN_PROGRESS.includes(q.state.data.status) ? 3000 : false),
  });
}

/** Loads a PO's details ahead of a click (row hover/touch), so opening it feels instant. */
export function usePrefetchPo() {
  const qc = useQueryClient();
  return (id: string) =>
    void qc.prefetchQuery({ queryKey: queryKeys.pos.detail(id), queryFn: () => api.getPo(id), staleTime: 10_000 });
}

/**
 * Server health and worker pause state. Fetched on page load and when the tab regains focus;
 * pass `pollMs` only while it matters (e.g. while a PO is being read, to spot a quota pause quickly).
 */
export function useSystemStatus(pollMs?: number, opts?: { retryWhileDown?: boolean }) {
  return useQuery({
    queryKey: queryKeys.status,
    queryFn: api.status,
    // While the server can't be reached, keep checking so the "can't connect" banner clears itself.
    refetchInterval: (q) => (opts?.retryWhileDown && q.state.status === "error" ? 10_000 : (pollMs ?? false)),
  });
}

/** Wi-Fi name and link for phones; fetched fresh each time the dialog opens. */
export function usePhoneLink(enabled: boolean) {
  return useQuery({ queryKey: queryKeys.phoneLink, queryFn: api.phoneLink, enabled, staleTime: 0 });
}

/** After any change to one PO: store the fresh copy and refresh lists, years and counts. */
function useOnPoChanged() {
  const qc = useQueryClient();
  return (po?: PurchaseOrder, id?: string) => {
    if (po) qc.setQueryData(queryKeys.pos.detail(po.id), po);
    else if (id) void qc.invalidateQueries({ queryKey: queryKeys.pos.detail(id) });
    void qc.invalidateQueries({ queryKey: queryKeys.pos.lists() });
    void qc.invalidateQueries({ queryKey: queryKeys.pos.years() });
    void qc.invalidateQueries({ queryKey: queryKeys.status });
  };
}

export function useCreatePo() {
  const changed = useOnPoChanged();
  return useMutation({ mutationFn: (label?: string) => api.createPo(label), onSuccess: (po) => changed(po) });
}

export function useUpdatePo(id: string) {
  const changed = useOnPoChanged();
  return useMutation({ mutationFn: (input: UpdatePoInput) => api.updatePo(id, input), onSuccess: (po) => changed(po) });
}

export function useExtractPo() {
  const changed = useOnPoChanged();
  return useMutation({ mutationFn: (id: string) => api.extractPo(id), onSuccess: (po) => changed(po) });
}

export function useDeletePo() {
  const qc = useQueryClient();
  const changed = useOnPoChanged();
  return useMutation({
    mutationFn: (id: string) => api.deletePo(id),
    onSuccess: (_v, id) => {
      qc.removeQueries({ queryKey: queryKeys.pos.detail(id) });
      changed();
    },
  });
}

export function useUploadPage(poId: string) {
  const changed = useOnPoChanged();
  return useMutation({
    mutationFn: (file: File) => api.uploadPage(poId, file),
    onSettled: () => changed(undefined, poId),
  });
}

export function useReorderPages(poId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (pageIds: string[]) => api.reorderPages(poId, pageIds),
    // Optimistic: show the new order at once, roll back if the server refuses.
    onMutate: async (pageIds) => {
      const key = queryKeys.pos.detail(poId);
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<PurchaseOrder>(key);
      if (previous) {
        const byId = new Map(previous.pages.map((p) => [p.id, p]));
        qc.setQueryData<PurchaseOrder>(key, {
          ...previous,
          pages: pageIds.map((id, i) => ({ ...byId.get(id)!, pageIndex: i })),
        });
      }
      return { previous };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previous) qc.setQueryData(queryKeys.pos.detail(poId), ctx.previous);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.pos.detail(poId) }),
  });
}

export function useDeletePage(poId: string) {
  const changed = useOnPoChanged();
  return useMutation({ mutationFn: (pageId: string) => api.deletePage(pageId), onSuccess: () => changed(undefined, poId) });
}
