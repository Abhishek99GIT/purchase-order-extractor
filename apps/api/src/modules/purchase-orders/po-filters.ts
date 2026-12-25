import type { Prisma } from "../../generated/prisma/client.js";
import type { ListPosQuery } from "./dto/purchase-order.dto.js";

export type PoFilters = Pick<ListPosQuery, "q" | "year" | "status" | "flagged">;

/** Columns the list can be sorted by (the web list's column ids). */
export const PO_SORT_KEYS = ["poNumber", "orderDate", "vendorName", "buyerName", "total", "items", "label"] as const;
export type PoSortKey = (typeof PO_SORT_KEYS)[number];

/**
 * ORDER BY for the list and the exports. Empty values always go last. Ties keep the newest first,
 * then id, so paging never shows a row twice or skips one.
 * "total" is the PO total, or the sub-total where no total was read (as the list shows it); Prisma
 * can't sort by "one or the other", so those rare POs come after the ones with a total.
 */
export function buildPoOrderBy(
  sort: PoSortKey | undefined,
  dir: "asc" | "desc",
): Prisma.PurchaseOrderOrderByWithRelationInput[] {
  const by = (field: "poNumber" | "orderDate" | "vendorName" | "buyerName" | "label" | "headerAmount" | "subTotal") => ({
    [field]: { sort: dir, nulls: "last" as const },
  });
  const tie: Prisma.PurchaseOrderOrderByWithRelationInput[] = [{ createdAt: "desc" }, { id: "asc" }];
  switch (sort) {
    case undefined:
      return [{ orderDate: { sort: "desc", nulls: "last" } }, ...tie];
    case "total":
      return [by("headerAmount"), by("subTotal"), ...tie];
    case "items":
      return [{ lineItems: { _count: dir } }, ...tie];
    default:
      return [by(sort), ...tie];
  }
}

/** One definition of search/filter, shared by the list page and the exports. */
export function buildPoWhere(f: PoFilters): Prisma.PurchaseOrderWhereInput {
  const contains = (s: string) => ({ contains: s, mode: "insensitive" as const });
  return {
    ...(f.year !== undefined && { year: f.year }),
    ...(f.status && { status: f.status }),
    ...(f.flagged !== undefined && { needsReview: f.flagged }),
    ...(f.q && {
      OR: [
        { poNumber: contains(f.q) },
        { label: contains(f.q) },
        { vendorName: contains(f.q) },
        { buyerName: contains(f.q) },
        { lineItems: { some: { description: contains(f.q) } } },
        { lineItems: { some: { partNumber: contains(f.q) } } },
      ],
    }),
  };
}
