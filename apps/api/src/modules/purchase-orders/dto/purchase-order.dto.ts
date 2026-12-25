import * as z from "zod";
import { PoStatus } from "../../../generated/prisma/enums.js";
import { parseAmount } from "../../extraction/extraction.validation.js";
import { PO_SORT_KEYS } from "../po-filters.js";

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
  status: z.enum(PoStatus).optional(),
  flagged: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
  /** Sorting happens here, not in the browser: the browser only has one page of the results. */
  sort: z.enum(PO_SORT_KEYS).optional(),
  dir: z.enum(["asc", "desc"]).default("desc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
});
export type ListPosQuery = z.infer<typeof ListPosQuerySchema>;

export const LineItemInputSchema = z.object({
  lineNo: text(50),
  partNumber: text(100),
  description: text(2000),
  quantity: amount,
  unit: text(30),
  unitPrice: amount,
  lineTotal: amount,
});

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
export type UpdatePoDto = z.infer<typeof UpdatePoSchema>;
