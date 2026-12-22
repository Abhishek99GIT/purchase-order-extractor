import { Module } from "@nestjs/common";
import { PoCleanupService } from "./po-cleanup.service.js";
import { PurchaseOrdersController } from "./purchase-orders.controller.js";
import { PurchaseOrdersService } from "./purchase-orders.service.js";

@Module({
  controllers: [PurchaseOrdersController],
  providers: [PurchaseOrdersService, PoCleanupService],
  exports: [PurchaseOrdersService],
})
export class PurchaseOrdersModule {}
