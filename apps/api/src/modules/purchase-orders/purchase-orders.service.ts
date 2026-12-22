import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "../../generated/prisma/client.js";
import { PoStatus } from "../../generated/prisma/enums.js";
import { PrismaService } from "../../infra/prisma/prisma.service.js";
import { FileStorage } from "../../infra/storage/file-storage.js";
import type { PoExtraction } from "../extraction/extraction.schema.js";
import { normalizeAmount, validateExtraction } from "../extraction/extraction.validation.js";
import type { CreatePoDto, ListPosQuery, UpdatePoDto } from "./dto/purchase-order.dto.js";
import { duplicatePoReason } from "./po-duplicates.js";
import { buildPoWhere } from "./po-filters.js";
import { assertTransition, DATA_EDITABLE } from "./po-status.js";

const detailInclude = {
  pages: { orderBy: { pageIndex: "asc" } },
  lineItems: { orderBy: { position: "asc" } },
} satisfies Prisma.PurchaseOrderInclude;

export type PoDetail = Prisma.PurchaseOrderGetPayload<{ include: typeof detailInclude }>;

@Injectable()
export class PurchaseOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: FileStorage,
  ) {}

  /** `imported`: created by the bulk import script, so never cleaned up as an abandoned upload. */
  create(dto: CreatePoDto, opts: { imported?: boolean } = {}) {
    return this.prisma.purchaseOrder.create({
      data: { label: dto.label ?? null, imported: opts.imported ?? false },
      include: detailInclude,
    });
  }

  async findOne(id: string): Promise<PoDetail> {
    const po = await this.prisma.purchaseOrder.findUnique({ where: { id }, include: detailInclude });
    if (!po) throw new NotFoundException(`Purchase order ${id} not found`);
    return po;
  }

  async list(q: ListPosQuery) {
    const where = buildPoWhere(q);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.purchaseOrder.findMany({
        where,
        orderBy: [{ orderDate: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: {
          _count: { select: { pages: true, lineItems: true } },
          pages: { orderBy: { pageIndex: "asc" }, take: 1, select: { id: true } },
        },
        omit: { rawExtraction: true },
      }),
      this.prisma.purchaseOrder.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  async years(): Promise<number[]> {
    // Only approved POs are listed in the app, so only their years are offered as filters.
    const rows = await this.prisma.purchaseOrder.findMany({
      where: { year: { not: null }, status: PoStatus.APPROVED },
      distinct: ["year"],
      select: { year: true },
      orderBy: { year: "desc" },
    });
    return rows.map((r) => r.year!);
  }

  async statusCounts(): Promise<Record<PoStatus, number>> {
    const groups = await this.prisma.purchaseOrder.groupBy({ by: ["status"], _count: { _all: true } });
    const counts = Object.fromEntries(Object.values(PoStatus).map((s) => [s, 0])) as Record<PoStatus, number>;
    for (const g of groups) counts[g.status] = g._count._all;
    return counts;
  }

  /** Queue the PO for extraction. Idempotent: an already queued/processing PO is returned unchanged. */
  async requestExtraction(id: string): Promise<PoDetail> {
    const po = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      select: { status: true, _count: { select: { pages: true } } },
    });
    if (!po) throw new NotFoundException(`Purchase order ${id} not found`);
    if (po.status === PoStatus.QUEUED || po.status === PoStatus.PROCESSING) return this.findOne(id);
    if (po._count.pages === 0) throw new ConflictException("Add at least one page before extracting");
    assertTransition(po.status, PoStatus.QUEUED);
    // Conditional update guards against a concurrent status change between read and write.
    const { count } = await this.prisma.purchaseOrder.updateMany({
      where: { id, status: po.status },
      data: { status: PoStatus.QUEUED, attempts: 0, nextAttemptAt: null, lastError: null, failureKind: null },
    });
    if (count === 0) throw new ConflictException("The purchase order changed meanwhile; reload and retry");
    return this.findOne(id);
  }

  async approve(id: string): Promise<PoDetail> {
    const po = await this.findOne(id);
    assertTransition(po.status, PoStatus.APPROVED);
    await this.prisma.purchaseOrder.update({
      where: { id },
      data: { status: PoStatus.APPROVED, approvedAt: new Date() },
    });
    return this.findOne(id);
  }

  async unapprove(id: string): Promise<PoDetail> {
    const po = await this.findOne(id);
    assertTransition(po.status, PoStatus.NEEDS_REVIEW);
    await this.prisma.purchaseOrder.update({
      where: { id },
      data: { status: PoStatus.NEEDS_REVIEW, approvedAt: null },
    });
    return this.findOne(id);
  }

  /**
   * Manual corrections. Re-runs the arithmetic checks on the edited data.
   * Without `approve` the PO goes (back) to review; with it, the edited data is approved in the same transaction.
   */
  async update(id: string, dto: UpdatePoDto): Promise<PoDetail> {
    const po = await this.findOne(id);
    if (!DATA_EDITABLE.includes(po.status)) {
      throw new ConflictException(`A purchase order in status ${po.status} cannot be edited`);
    }

    const merged: PoExtraction = {
      poNumber: dto.poNumber !== undefined ? dto.poNumber : po.poNumber,
      orderDate:
        dto.orderDate !== undefined ? dto.orderDate : (po.orderDate?.toISOString().slice(0, 10) ?? null),
      orderDateLabel: null,
      currency: dto.currency !== undefined ? dto.currency : po.currency,
      buyerName: dto.buyerName !== undefined ? dto.buyerName : po.buyerName,
      vendorName: dto.vendorName !== undefined ? dto.vendorName : po.vendorName,
      lineItems: (dto.lineItems ?? po.lineItems.map(lineItemToInput)).map((li) => ({ ...li })),
      subTotalPrinted: null,
      subTotal: dto.subTotal !== undefined ? dto.subTotal : (po.subTotal?.toString() ?? null),
      headerAmountPrinted: null,
      headerAmount: dto.headerAmount !== undefined ? dto.headerAmount : (po.headerAmount?.toString() ?? null),
      unreadableFields: [],
      handwrittenNotes: po.handwrittenNotes,
    };
    const check = validateExtraction(merged);
    const dupe = await duplicatePoReason(this.prisma, merged.poNumber, id);
    if (dupe) {
      check.reasons.push(dupe);
      check.needsReview = true;
    }
    const nextStatus = dto.approve ? PoStatus.APPROVED : PoStatus.NEEDS_REVIEW;
    assertTransition(po.status, nextStatus);

    const ops: Prisma.PrismaPromise<unknown>[] = [];
    if (dto.lineItems) {
      ops.push(this.prisma.lineItem.deleteMany({ where: { poId: id } }));
      ops.push(
        this.prisma.lineItem.createMany({
          data: merged.lineItems.map((li, i) => ({
            poId: id,
            position: i,
            lineNo: li.lineNo,
            partNumber: li.partNumber,
            description: li.description,
            quantity: normalizeAmount(li.quantity),
            unit: li.unit,
            unitPrice: normalizeAmount(li.unitPrice),
            lineTotal: normalizeAmount(li.lineTotal),
            flags: check.lineFlags[i] ?? [],
          })),
        }),
      );
    }
    ops.push(
      this.prisma.purchaseOrder.update({
        where: { id },
        data: {
          ...(dto.label !== undefined && { label: dto.label }),
          poNumber: merged.poNumber,
          orderDate: check.year !== null && merged.orderDate ? new Date(`${merged.orderDate}T00:00:00Z`) : null,
          year: check.year,
          currency: merged.currency,
          buyerName: merged.buyerName,
          vendorName: merged.vendorName,
          subTotal: normalizeAmount(merged.subTotal),
          headerAmount: normalizeAmount(merged.headerAmount),
          needsReview: check.needsReview,
          reviewReasons: check.reasons,
          status: nextStatus,
          approvedAt: dto.approve ? new Date() : null,
        },
      }),
    );
    await this.prisma.$transaction(ops);
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    const po = await this.findOne(id);
    if (po.status === PoStatus.PROCESSING) throw new ConflictException("Wait until extraction finishes");
    await this.prisma.purchaseOrder.delete({ where: { id } }); // pages and line items cascade
    // Files go after the rows: a leftover file is harmless, a row pointing at a missing file is not.
    await Promise.all(po.pages.flatMap((p) => [this.storage.delete(p.fileKey), this.storage.delete(p.originalKey)]));
  }

  /**
   * Deletes POs started in the app but never approved (browser closed mid-way, failed and not dismissed).
   * Imported POs and anything ever approved are kept. Returns how many were deleted.
   */
  async removeAbandoned(olderThan: Date): Promise<number> {
    const stale = await this.prisma.purchaseOrder.findMany({
      where: {
        imported: false,
        approvedAt: null,
        status: { notIn: [PoStatus.APPROVED, PoStatus.PROCESSING] },
        updatedAt: { lt: olderThan },
      },
      select: { id: true },
    });
    let removed = 0;
    for (const { id } of stale) {
      try {
        await this.remove(id);
        removed++;
      } catch {
        // Started processing or was deleted meanwhile: try again on the next run.
      }
    }
    return removed;
  }
}

function lineItemToInput(li: PoDetail["lineItems"][number]) {
  return {
    lineNo: li.lineNo,
    partNumber: li.partNumber,
    description: li.description,
    quantity: li.quantity?.toString() ?? null,
    unit: li.unit,
    unitPrice: li.unitPrice?.toString() ?? null,
    lineTotal: li.lineTotal?.toString() ?? null,
  };
}
