import { Module } from "@nestjs/common";
import { ExtractionModule } from "../extraction/extraction.module.js";
import { PurchaseOrdersModule } from "../purchase-orders/purchase-orders.module.js";
import { SystemController } from "./system.controller.js";

@Module({
  imports: [ExtractionModule, PurchaseOrdersModule],
  controllers: [SystemController],
})
export class SystemModule {}
