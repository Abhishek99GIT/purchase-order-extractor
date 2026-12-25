import { Body, Controller, Get, HttpCode, Post, ServiceUnavailableException } from "@nestjs/common";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js";
import { PrismaService } from "../../infra/prisma/prisma.service.js";
import { ExtractionWorkerService } from "../extraction/extraction-worker.service.js";
import { PurchaseOrdersService } from "../purchase-orders/purchase-orders.service.js";
import { type ClientLog, ClientLogSchema, SystemService } from "./system.service.js";

@Controller()
export class SystemController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly worker: ExtractionWorkerService,
    private readonly pos: PurchaseOrdersService,
    private readonly system: SystemService,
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

  /** Errors from the browser (crashes, failed renders), so they show up in the server log. */
  @Post("client-log")
  @HttpCode(204)
  clientLog(@Body(new ZodValidationPipe(ClientLogSchema)) body: ClientLog) {
    this.system.logClientError(body);
  }

  /** Wi-Fi name and address for opening the app on a phone (written by phone-link.ps1 on the PC). */
  @Get("phone-link")
  phoneLink() {
    return this.system.phoneLink();
  }
}
