import type { PrismaService } from "../../infra/prisma/prisma.service.js";

/** Review reason when another PO already has this PO number, else null. Duplicates are flagged, never blocked. */
export async function duplicatePoReason(prisma: PrismaService, poNumber: string | null, excludeId: string) {
  if (!poNumber) return null;
  const dupes = await prisma.purchaseOrder.findMany({
    where: { poNumber, id: { not: excludeId } },
    select: { id: true, label: true },
    take: 5,
  });
  if (dupes.length === 0) return null;
  return `Possible duplicate: PO number also in ${dupes.map((d) => d.label ?? d.id.slice(0, 8)).join(", ")}`;
}
