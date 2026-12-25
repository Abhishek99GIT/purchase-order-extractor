/** Mirrors the NestJS API responses. Decimals arrive as strings to keep them exact. */

export const PO_STATUSES = [
  "DRAFT",
  "QUEUED",
  "PROCESSING",
  "NEEDS_REVIEW",
  "WAITING_QUOTA",
  "FAILED",
  "APPROVED",
] as const;
export type PoStatus = (typeof PO_STATUSES)[number];

export interface Page {
  id: string;
  poId: string;
  pageIndex: number;
  originalName: string;
  width: number;
  height: number;
  sizeBytes: number;
  sharpness: number;
  createdAt: string;
}

export interface LineItem {
  id: string;
  position: number;
  lineNo: string | null;
  partNumber: string | null;
  description: string | null;
  quantity: string | null;
  unit: string | null;
  unitPrice: string | null;
  lineTotal: string | null;
  flags: string[];
}

/** Why the last extraction attempt failed (see FailureKind in the Prisma schema). */
export type FailureKind = "QUOTA" | "UNREADABLE" | "SERVICE" | "CONNECTION";

export interface PurchaseOrderBase {
  id: string;
  status: PoStatus;
  imported: boolean;
  failureKind: FailureKind | null;
  label: string | null;
  poNumber: string | null;
  orderDate: string | null;
  year: number | null;
  currency: string | null;
  buyerName: string | null;
  vendorName: string | null;
  subTotal: string | null;
  headerAmount: string | null;
  needsReview: boolean;
  reviewReasons: string[];
  handwrittenNotes: string[];
  model: string | null;
  lastError: string | null;
  attempts: number;
  nextAttemptAt: string | null;
  extractedAt: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseOrder extends PurchaseOrderBase {
  pages: Page[];
  lineItems: LineItem[];
}

export interface PurchaseOrderListItem extends PurchaseOrderBase {
  _count: { pages: number; lineItems: number };
  pages: { id: string }[];
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Must match PO_SORT_KEYS in the API (po-filters.ts). */
export const PO_SORT_KEYS = ["poNumber", "orderDate", "vendorName", "buyerName", "total", "items", "label"] as const;
export type PoSortKey = (typeof PO_SORT_KEYS)[number];

export interface PoFilters {
  q?: string;
  year?: number;
  status?: PoStatus;
  flagged?: boolean;
  /** Sorted by the server, so it covers every PO, not just the page on screen. */
  sort?: PoSortKey;
  dir?: "asc" | "desc";
}

export interface SystemStatus {
  counts: Record<PoStatus, number>;
  worker: {
    enabled: boolean;
    running: boolean;
    pausedUntil: string | null;
    pauseReason: string | null;
    pauseKind: "quota" | "rate" | null;
    currentPoId: string | null;
  };
}

/** How phones on the same Wi-Fi open the app, as last noted on the laptop (phone-link.ps1). */
export type PhoneLink =
  | {
      available: true;
      enabled: boolean;
      wifiName: string | null;
      ip: string | null;
      url: string | null;
      networkCategory: string | null;
      updatedAt: string;
    }
  | { available: false };

export interface UploadResult {
  added: string[];
  warnings: { file: string; message: string }[];
  errors: { file: string; message: string }[];
}

export interface LineItemInput {
  lineNo: string | null;
  partNumber: string | null;
  description: string | null;
  quantity: string | null;
  unit: string | null;
  unitPrice: string | null;
  lineTotal: string | null;
}

export interface UpdatePoInput {
  label?: string | null;
  poNumber?: string | null;
  orderDate?: string | null;
  currency?: string | null;
  buyerName?: string | null;
  vendorName?: string | null;
  subTotal?: string | null;
  headerAmount?: string | null;
  lineItems?: LineItemInput[];
  /** Save and approve in one step. */
  approve?: boolean;
}
