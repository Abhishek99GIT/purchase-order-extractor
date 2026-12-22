import type { Prisma } from "../../generated/prisma/client.js";
import type { ListPosQuery } from "./dto/purchase-order.dto.js";

export type PoFilters = Pick<ListPosQuery, "q" | "year" | "status" | "flagged">;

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
