import * as z from "zod";
import { parseAmount } from "./decimal.js";

/** Same values as the PoStatus enum in the Prisma schema (the API checks this at compile time). */
export const PO_STATUSES = ["DRAFT", "QUEUED", "PROCESSING", "NEEDS_REVIEW", "WAITING_QUOTA", "FAILED", "APPROVED"] as const;
export type PoStatus = (typeof PO_STATUSES)[number];

/** Why the last extraction attempt failed (FailureKind in the Prisma schema). */
export const FAILURE_KINDS = ["QUOTA", "UNREADABLE", "SERVICE", "CONNECTION"] as const;
export type FailureKind = (typeof FAILURE_KINDS)[number];

/** Columns the list can be sorted by (the web list's column ids). Sorting is done by the API. */
export const PO_SORT_KEYS = ["poNumber", "orderDate", "vendorName", "buyerName", "total", "items", "label"] as const;
export type PoSortKey = (typeof PO_SORT_KEYS)[number];

// ---- Requests (validated by the API, typed in the web app) ----

const text = (max: number) => z.string().trim().max(max).nullable();
const amount = z
  .string()
  .trim()
  .nullable()
  .refine((v) => v === null || v === "" || parseAmount(v) !== null, { message: "Not a number" })
  .transform((v) => (v === "" ? null : v));

export const CreatePoSchema = z.object({ label: z.string().trim().max(200).optional() }).default({});
export type CreatePoDto = z.infer<typeof CreatePoSchema>;

export const ListPosQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  year: z.coerce.number().int().min(1900).max(2200).optional(),
  status: z.enum(PO_STATUSES).optional(),
  flagged: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
  /** Sorting happens in the API, not in the browser: the browser only has one page of the results. */
  sort: z.enum(PO_SORT_KEYS).optional(),
  dir: z.enum(["asc", "desc"]).default("desc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
});
export type ListPosQuery = z.infer<typeof ListPosQuerySchema>;

/** Search and filters as the web app holds them (the query string form of ListPosQuery). */
export interface PoFilters {
  q?: string;
  year?: number;
  status?: PoStatus;
  flagged?: boolean;
  sort?: PoSortKey;
  dir?: "asc" | "desc";
}

export const LineItemInputSchema = z.object({
  lineNo: text(50),
  partNumber: text(100),
  description: text(2000),
  quantity: amount,
  unit: text(30),
  unitPrice: amount,
  lineTotal: amount,
});
export type LineItemInput = z.input<typeof LineItemInputSchema>;

export const UpdatePoSchema = z
  .object({
    label: text(200),
    poNumber: text(100),
    orderDate: z.iso.date().nullable(),
    currency: text(10),
    buyerName: text(300),
    vendorName: text(300),
    subTotal: amount,
    headerAmount: amount,
    /** When present, replaces all line items. */
    lineItems: z.array(LineItemInputSchema).max(500),
    /** Save and approve in one step (the reviewer confirms the data as saved). */
    approve: z.boolean(),
  })
  .partial();
/** What the web app sends. */
export type UpdatePoInput = z.input<typeof UpdatePoSchema>;
/** What the API gets after validation. */
export type UpdatePoDto = z.output<typeof UpdatePoSchema>;

// ---- Responses (JSON: decimals and dates arrive as strings, to keep them exact) ----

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

export interface WorkerStatus {
  enabled: boolean;
  running: boolean;
  pausedUntil: string | null;
  pauseReason: string | null;
  /** "quota": nothing will be extracted until pausedUntil; "rate": a short wait, then it continues. */
  pauseKind: "quota" | "rate" | null;
  currentPoId: string | null;
}

export interface SystemStatus {
  counts: Record<PoStatus, number>;
  worker: WorkerStatus;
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

export interface UploadMessage {
  file: string;
  message: string;
}

export interface UploadResult {
  added: string[];
  warnings: UploadMessage[];
  errors: UploadMessage[];
}
