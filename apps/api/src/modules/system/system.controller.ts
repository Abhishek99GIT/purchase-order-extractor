import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { PrismaService } from "../../infra/prisma/prisma.service.js";
import { ExtractionWorkerService } from "../extraction/extraction-worker.service.js";
import { PurchaseOrdersService } from "../purchase-orders/purchase-orders.service.js";

@Controller()
export class SystemController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly worker: ExtractionWorkerService,
    private readonly pos: PurchaseOrdersService,
  ) {}

  @Get("health")
  async health() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({ ok: false, db: "down" });
    }
    return { ok: true, db: "up" };
  }

  /** Dashboard data: counts per status and worker state (for the quota / rate-limit banner). */
  @Get("status")
  async status() {
    return { counts: await this.pos.statusCounts(), worker: this.worker.getStatus() };
  }
}
