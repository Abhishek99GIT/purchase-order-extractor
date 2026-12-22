import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Env } from "../../config/env.js";
import { PurchaseOrdersService } from "./purchase-orders.service.js";

/** A PO left unapproved this long (browser closed mid-way) is treated as abandoned. */
export const ABANDONED_AFTER_MS = 24 * 60 * 60_000;
const RUN_EVERY_MS = 60 * 60_000;

/**
 * The app only lists approved POs, so an unfinished one would otherwise sit in the database unseen.
 * Runs in the API process only (scripts turn the worker off, and this with it).
 */
@Injectable()
export class PoCleanupService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(PoCleanupService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly pos: PurchaseOrdersService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  onApplicationBootstrap() {
    if (!this.config.get("WORKER_ENABLED", { infer: true })) return;
    void this.run();
    this.timer = setInterval(() => void this.run(), RUN_EVERY_MS);
    this.timer.unref();
  }

  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }

  private async run() {
    try {
      const n = await this.pos.removeAbandoned(new Date(Date.now() - ABANDONED_AFTER_MS));
      if (n) this.logger.log(`Deleted ${n} abandoned purchase order(s) (never approved, idle over 24 h)`);
    } catch (err) {
      this.logger.error(`Cleanup failed: ${(err as Error).message}`);
    }
  }
}
