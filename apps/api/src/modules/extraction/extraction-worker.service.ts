import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Env } from "../../config/env.js";
import { FailureKind, PoStatus } from "../../generated/prisma/enums.js";
import { PrismaService } from "../../infra/prisma/prisma.service.js";
import { duplicatePoReason } from "../purchase-orders/po-duplicates.js";
import { ExtractionService } from "./extraction.service.js";
import { decideRetry } from "./retry-policy.js";

export interface WorkerStatus {
  enabled: boolean;
  running: boolean;
  pausedUntil: string | null;
  pauseReason: string | null;
  /** "quota": nothing will be extracted until pausedUntil; "rate": a short wait, then it continues. */
  pauseKind: "quota" | "rate" | null;
  currentPoId: string | null;
}

/**
 * Background extraction worker. The PurchaseOrder.status column is the queue:
 * one PO at a time is claimed with FOR UPDATE SKIP LOCKED, extracted, and saved.
 * State lives in the DB, so a restart loses nothing.
 */
@Injectable()
export class ExtractionWorkerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(ExtractionWorkerService.name);
  private timer: NodeJS.Timeout | null = null;
  private stopping = false;
  private lastCallAt = 0;
  private pausedUntil: Date | null = null;
  private pauseReason: string | null = null;
  private pauseKind: "quota" | "rate" | null = null;
  private currentPoId: string | null = null;
  private loop: Promise<void> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly extraction: ExtractionService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async onApplicationBootstrap() {
    if (!this.config.get("WORKER_ENABLED", { infer: true })) {
      this.logger.log("Extraction worker disabled (WORKER_ENABLED=false)");
      return;
    }
    // Anything left PROCESSING was interrupted by a shutdown or crash: put it back in the queue.
    const { count } = await this.prisma.purchaseOrder.updateMany({
      where: { status: PoStatus.PROCESSING },
      data: { status: PoStatus.QUEUED, nextAttemptAt: null },
    });
    if (count) this.logger.warn(`Re-queued ${count} purchase order(s) interrupted while processing`);
    this.schedule(0);
  }

  async onApplicationShutdown() {
    this.stopping = true;
    if (this.timer) clearTimeout(this.timer);
    await this.loop; // let an in-flight extraction finish saving
  }

  getStatus(): WorkerStatus {
    const paused = this.pausedUntil && this.pausedUntil > new Date() ? this.pausedUntil : null;
    return {
      enabled: this.config.get("WORKER_ENABLED", { infer: true }),
      running: !this.stopping,
      pausedUntil: paused?.toISOString() ?? null,
      pauseReason: paused ? this.pauseReason : null,
      pauseKind: paused ? this.pauseKind : null,
      currentPoId: this.currentPoId,
    };
  }

  private schedule(ms: number) {
    if (this.stopping) return;
    this.timer = setTimeout(() => {
      this.loop = this.tick().finally(() => (this.loop = null));
    }, ms);
  }

  private async tick() {
    let next = this.config.get("WORKER_POLL_MS", { infer: true });
    try {
      const now = Date.now();
      if (this.pausedUntil && this.pausedUntil.getTime() > now) {
        next = Math.min(this.pausedUntil.getTime() - now, 60_000);
        return;
      }
      const gap = this.config.get("WORKER_MIN_INTERVAL_MS", { infer: true }) - (now - this.lastCallAt);
      if (gap > 0) {
        next = gap;
        return;
      }
      const id = await this.claimNext();
      if (!id) return;
      this.lastCallAt = Date.now();
      await this.process(id);
      next = 0; // more work may be waiting; the interval check above spaces the calls
    } catch (err) {
      this.logger.error(`Worker tick failed: ${(err as Error).message}`, (err as Error).stack);
    } finally {
      this.schedule(next);
    }
  }

  /** Atomically moves the oldest due PO to PROCESSING and returns its id. */
  private async claimNext(): Promise<string | null> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      UPDATE "PurchaseOrder"
         SET "status" = 'PROCESSING'::"PoStatus", "attempts" = "attempts" + 1, "updatedAt" = now()
       WHERE "id" = (
         SELECT "id" FROM "PurchaseOrder"
          WHERE "status" IN ('QUEUED'::"PoStatus", 'WAITING_QUOTA'::"PoStatus")
            AND ("nextAttemptAt" IS NULL OR "nextAttemptAt" <= now())
          ORDER BY "createdAt"
          LIMIT 1
          FOR UPDATE SKIP LOCKED)
      RETURNING "id"`;
    return rows[0]?.id ?? null;
  }

  private async process(id: string) {
    this.currentPoId = id;
    try {
      const po = await this.prisma.purchaseOrder.findUniqueOrThrow({
        where: { id },
        include: { pages: { orderBy: { pageIndex: "asc" } } },
      });
      if (po.pages.length === 0) {
        await this.prisma.purchaseOrder.update({
          where: { id },
          data: { status: PoStatus.FAILED, lastError: "No pages to extract", failureKind: FailureKind.UNREADABLE },
        });
        return;
      }

      let data;
      try {
        data = await this.extraction.extractFromPages(po.pages.map((p) => p.fileKey));
      } catch (err) {
        await this.handleFailure(id, po.attempts, err);
        return;
      }

      const dupe = await duplicatePoReason(this.prisma, data.po.poNumber, id);
      if (dupe) {
        data.po.needsReview = true;
        data.po.reviewReasons.push(dupe);
      }

      const { rawExtraction, ...fields } = data.po;
      await this.prisma.$transaction([
        this.prisma.lineItem.deleteMany({ where: { poId: id } }),
        this.prisma.lineItem.createMany({ data: data.lineItems.map((li) => ({ ...li, poId: id })) }),
        this.prisma.purchaseOrder.update({
          where: { id },
          data: {
            ...fields,
            rawExtraction: rawExtraction as object,
            status: PoStatus.NEEDS_REVIEW,
            lastError: null,
            failureKind: null,
            nextAttemptAt: null,
            extractedAt: new Date(),
          },
        }),
      ]);
      this.logger.log(`Extracted PO ${id} (${data.po.poNumber ?? "no number"}), review: ${data.po.needsReview}`);
    } finally {
      this.currentPoId = null;
    }
  }

  private async handleFailure(id: string, attempts: number, err: unknown) {
    const maxAttempts = this.config.get("WORKER_MAX_ATTEMPTS", { infer: true });
    const d = decideRetry(err, attempts, maxAttempts);
    if (d.pauseAllUntil) {
      this.pausedUntil = d.pauseAllUntil;
      const quota = d.status === PoStatus.WAITING_QUOTA;
      this.pauseReason = quota ? "Daily AI quota used up" : "AI rate limit reached";
      this.pauseKind = quota ? "quota" : "rate";
    }
    this.logger.warn(`PO ${id} attempt ${attempts} failed -> ${d.status}: ${d.lastError}`);
    await this.prisma.purchaseOrder.update({
      where: { id },
      data: {
        status: d.status,
        nextAttemptAt: d.nextAttemptAt,
        lastError: d.lastError.slice(0, 2000),
        failureKind: d.failureKind,
        ...(d.refundAttempt ? { attempts: { decrement: 1 } } : {}),
      },
    });
  }
}
