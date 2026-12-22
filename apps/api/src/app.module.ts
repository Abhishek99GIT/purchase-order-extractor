import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { validateEnv } from "./config/env.js";
import { PrismaModule } from "./infra/prisma/prisma.module.js";
import { StorageModule } from "./infra/storage/storage.module.js";
import { ExportModule } from "./modules/export/export.module.js";
import { ExtractionModule } from "./modules/extraction/extraction.module.js";
import { PagesModule } from "./modules/pages/pages.module.js";
import { PurchaseOrdersModule } from "./modules/purchase-orders/purchase-orders.module.js";
import { SystemModule } from "./modules/system/system.module.js";

@Module({
  imports: [
    // .env is already in process.env (src/config/load-env.ts); this only validates it.
    ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, validate: validateEnv }),
    PrismaModule,
    StorageModule,
    PurchaseOrdersModule,
    PagesModule,
    ExtractionModule,
    ExportModule,
    SystemModule,
  ],
})
export class AppModule {}
