/**
 * Bulk import: every subfolder of <root> is ONE purchase order; its images are the pages,
 * in file-name order. Uses the same services as the API (no second code path) and queues
 * each PO for extraction; the running API's worker then processes them.
 *
 * Resumable: a subfolder whose name is already used as a PO label is skipped.
 *
 * Usage (after `npm run build`): npm run import -- <root-folder> [--no-extract]
 */
import "../src/config/load-env.js"; // must stay first
import "./worker-off.js"; // must come before AppModule
import "reflect-metadata";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../src/app.module.js";
import { PrismaService } from "../src/infra/prisma/prisma.service.js";
import { PagesService } from "../src/modules/pages/pages.service.js";
import { PurchaseOrdersService } from "../src/modules/purchase-orders/purchase-orders.service.js";

const IMAGE = /\.(jpe?g|png|webp|tiff?)$/i;

async function main() {
  const args = process.argv.slice(2);
  const root = args.find((a) => !a.startsWith("--"));
  if (!root) {
    console.error("Usage: npm run import -- <root-folder> [--no-extract]");
    process.exit(1);
  }
  const extract = !args.includes("--no-extract");

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ["error", "warn"] });
  const log = new Logger("BulkImport");
  const prisma = app.get(PrismaService);
  const pos = app.get(PurchaseOrdersService);
  const pages = app.get(PagesService);

  const folders = (await readdir(root, { withFileTypes: true }))
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  let imported = 0;
  let skipped = 0;
  let failed = 0;
  for (const name of folders) {
    const dir = path.join(root, name);
    try {
      if (await prisma.purchaseOrder.findFirst({ where: { label: name }, select: { id: true } })) {
        skipped++;
        continue;
      }
      const files = (await readdir(dir))
        .filter((f) => IMAGE.test(f))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      if (files.length === 0) {
        log.warn(`${name}: no images, skipped`);
        skipped++;
        continue;
      }
      const po = await pos.create({ label: name }, { imported: true });
      const result = await pages.addPages(
        po.id,
        await Promise.all(files.map(async (f) => ({ originalname: f, buffer: await readFile(path.join(dir, f)) }))),
      );
      for (const w of result.warnings) log.warn(`${name}/${w.file}: ${w.message}`);
      for (const e of result.errors) log.error(`${name}/${e.file}: ${e.message}`);
      if (result.added.length === 0) {
        await pos.remove(po.id); // nothing usable: do not leave an empty PO that blocks a re-run
        failed++;
        continue;
      }
      if (extract) await pos.requestExtraction(po.id);
      imported++;
      log.log(`${name}: ${result.added.length} page(s)${extract ? ", queued" : ""}`);
    } catch (err) {
      failed++;
      log.error(`${name}: ${(err as Error).message}`);
    }
  }

  console.log(`Done. Imported ${imported}, skipped ${skipped} (already imported or empty), failed ${failed}.`);
  await app.close();
}

void main();
