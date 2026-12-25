"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { PO_SORT_KEYS, type PoFilters, type PoSortKey } from "@/lib/api/types";

export const PAGE_SIZE = 50;

/** Filters the user can change. The list always shows approved POs only. */
type EditableFilters = Pick<PoFilters, "q" | "year" | "sort" | "dir"> & { page: number };

/** List filters live in the URL, so a filtered view can be bookmarked and survives a refresh. */
export function useListFilters() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const filters = useMemo(() => {
    const year = Number(params.get("year"));
    const page = Number(params.get("page"));
    const sort = params.get("sort");
    return {
      q: params.get("q") ?? undefined,
      year: Number.isInteger(year) && year > 0 ? year : undefined,
      // Unfinished POs are never listed: a PO appears here once it is approved.
      status: "APPROVED",
      sort: PO_SORT_KEYS.includes(sort as PoSortKey) ? (sort as PoSortKey) : undefined,
      dir: params.get("dir") === "asc" ? "asc" : "desc",
      page: Number.isInteger(page) && page > 0 ? page : 1,
      pageSize: PAGE_SIZE,
    } satisfies PoFilters & { page: number; pageSize: number };
  }, [params]);

  const setFilters = useCallback(
    (patch: Partial<EditableFilters>) => {
      const next = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined || v === "" || v === null) next.delete(k);
        else next.set(k, String(v));
      }
      if (!("page" in patch)) next.delete("page"); // any filter change goes back to page 1
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  return { filters, setFilters };
}
