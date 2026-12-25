import type {
  Paged,
  PoFilters,
  PurchaseOrder,
  PurchaseOrderListItem,
  SystemStatus,
  PhoneLink,
  UpdatePoInput,
  UploadResult,
} from "./types";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, init);
  } catch {
    // No response at all: Wi-Fi dropped, laptop asleep, or the app is not running.
    throw new ApiError("Network error", 0);
  }
  if (!res.ok) {
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      body = undefined;
    }
    const message =
      (body as { message?: unknown })?.message && typeof (body as { message: unknown }).message === "string"
        ? (body as { message: string }).message
        : `Request failed (${res.status})`;
    throw new ApiError(message, res.status, body);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: body === undefined ? undefined : JSON.stringify(body),
});

export function filtersToSearch(f: PoFilters & { page?: number; pageSize?: number }): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.year !== undefined) p.set("year", String(f.year));
  if (f.status) p.set("status", f.status);
  if (f.flagged !== undefined) p.set("flagged", String(f.flagged));
  if (f.sort) {
    p.set("sort", f.sort);
    p.set("dir", f.dir ?? "desc");
  }
  if (f.page) p.set("page", String(f.page));
  if (f.pageSize) p.set("pageSize", String(f.pageSize));
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** Typed API client. Components never call fetch directly; hooks in src/hooks wrap these. */
export const api = {
  listPos: (f: PoFilters & { page: number; pageSize: number }) =>
    request<Paged<PurchaseOrderListItem>>(`/pos${filtersToSearch(f)}`),
  years: () => request<number[]>("/pos/years"),
  getPo: (id: string) => request<PurchaseOrder>(`/pos/${id}`),
  createPo: (label?: string) => request<PurchaseOrder>("/pos", json("POST", label ? { label } : {})),
  updatePo: (id: string, input: UpdatePoInput) => request<PurchaseOrder>(`/pos/${id}`, json("PATCH", input)),
  deletePo: (id: string) => request<void>(`/pos/${id}`, { method: "DELETE" }),
  extractPo: (id: string) => request<PurchaseOrder>(`/pos/${id}/extract`, { method: "POST" }),
  approvePo: (id: string) => request<PurchaseOrder>(`/pos/${id}/approve`, { method: "POST" }),
  unapprovePo: (id: string) => request<PurchaseOrder>(`/pos/${id}/unapprove`, { method: "POST" }),
  uploadPage: (poId: string, file: File) => {
    const form = new FormData();
    form.append("files", file);
    return request<UploadResult>(`/pos/${poId}/pages`, { method: "POST", body: form });
  },
  reorderPages: (poId: string, pageIds: string[]) =>
    request<void>(`/pos/${poId}/pages/order`, json("PUT", { pageIds })),
  deletePage: (pageId: string) => request<void>(`/pages/${pageId}`, { method: "DELETE" }),
  status: () => request<SystemStatus>("/status"),
  phoneLink: () => request<PhoneLink>("/phone-link"),
};

/** "thumb" is a small JPEG for lists and page strips; "page" the processed page; "original" the upload. */
export const pageImageUrl = (pageId: string, variant: "page" | "original" | "thumb" = "page") =>
  `/api/pages/${pageId}/image${variant === "page" ? "" : `?variant=${variant}`}`;

/**
 * Sends a browser-side error to the server log (see logs.bat). Never throws, never retries:
 * logging must not cause new problems. keepalive lets it finish while the page unloads.
 */
export function logClientError(kind: string, error: unknown, extra?: Record<string, unknown>) {
  try {
    const e = error instanceof Error ? error : new Error(String(error));
    void fetch("/api/client-log", {
      method: "POST",
      headers: { "content-type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        kind,
        message: e.message.slice(0, 1000),
        stack: e.stack?.slice(0, 4000),
        url: location.pathname + location.search,
        userAgent: navigator.userAgent.slice(0, 300),
        ...(extra && { extra: JSON.stringify(extra).slice(0, 1000) }),
      }),
    }).catch(() => undefined);
  } catch {
    // ignore
  }
}

export const exportUrl = (format: "csv" | "xlsx", f: PoFilters) => `/api/export/${format}${filtersToSearch(f)}`;
