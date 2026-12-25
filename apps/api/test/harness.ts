import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import sharp from "sharp";
import request from "supertest";
import { AppModule } from "../src/app.module.js";
import { requestLog } from "../src/common/request-log.js";
import { PrismaService } from "../src/infra/prisma/prisma.service.js";
import type { PoExtraction } from "../src/modules/extraction/extraction.schema.js";
import { EXTRACTION_PROVIDER } from "../src/modules/extraction/extraction.tokens.js";
import type { ExtractionProvider, ExtractionResult } from "../src/modules/extraction/providers/extraction-provider.interface.js";

/** Stands in for Gemini: each test says what the next extraction returns (or throws). */
export class FakeProvider implements ExtractionProvider {
  next: () => Promise<ExtractionResult> = () => Promise.reject(new Error("FakeProvider: no result set"));
  calls = 0;
  extract(): Promise<ExtractionResult> {
    this.calls++;
    return this.next();
  }
  returns(extraction: PoExtraction) {
    this.next = () => Promise.resolve({ extraction, model: "fake", raw: JSON.stringify(extraction) });
  }
}

export interface Harness {
  app: INestApplication;
  http: ReturnType<typeof request>;
  prisma: PrismaService;
  ai: FakeProvider;
  close(): Promise<void>;
}

/** The real app (same modules as main.ts) with the AI swapped for a fake. */
export async function startApp(): Promise<Harness> {
  const ai = new FakeProvider();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(EXTRACTION_PROVIDER)
    .useValue(ai)
    .compile();
  const app = moduleRef.createNestApplication({ logger: ["error"] });
  app.use(requestLog);
  app.setGlobalPrefix("api");
  await app.init();
  return {
    app,
    http: request(app.getHttpServer()),
    prisma: app.get(PrismaService),
    ai,
    close: () => app.close(),
  };
}

/** Empties every table (fast, keeps the schema). */
export async function resetDb(prisma: PrismaService) {
  await prisma.$executeRawUnsafe(`TRUNCATE "LineItem", "Page", "PurchaseOrder" RESTART IDENTITY CASCADE`);
}

/** A real JPEG page photo (white, with some dark lines so it is not "blurry"); `seed` makes each unique. */
export function pagePhoto(seed: number): Promise<Buffer> {
  const lines = Array.from({ length: 30 }, (_, i) => `<rect x="80" y="${100 + i * 45}" width="${600 + ((seed * 37 + i * 53) % 400)}" height="6" fill="#111"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1600"><rect width="100%" height="100%" fill="#fff"/>${lines}</svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer();
}

/** A consistent extraction: 2 x 5,000.00 = 10,000.00, sub-total and total 10,000.00. */
export function goodExtraction(overrides: Partial<PoExtraction> = {}): PoExtraction {
  return {
    poNumber: "4500011111",
    orderDate: "2026-03-04",
    orderDateLabel: "Order date",
    currency: "INR",
    buyerName: "Example Buyer Pvt Ltd",
    vendorName: "Sample Supplies",
    lineItems: [
      { lineNo: "10", partNumber: "P-1", description: "Hydraulic pump", quantity: "2", unit: "EA", unitPrice: "5,000.00", lineTotal: "10,000.00" },
    ],
    subTotalPrinted: "10,000.00",
    subTotal: "10000.00",
    headerAmountPrinted: "10,000.00",
    headerAmount: "10000.00",
    unreadableFields: [],
    handwrittenNotes: [],
    ...overrides,
  };
}

/** Polls until the PO reaches one of `statuses` (the worker runs in the background). */
export async function waitForStatus(h: Harness, id: string, statuses: string[], timeoutMs = 10_000) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const res = await h.http.get(`/api/pos/${id}`);
    if (statuses.includes(res.body.status)) return res.body;
    if (Date.now() > end) throw new Error(`PO ${id} stayed ${res.body.status}, expected ${statuses.join("/")}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}
