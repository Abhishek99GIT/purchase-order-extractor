import { Inject, Injectable } from "@nestjs/common";
import { FileStorage } from "../../infra/storage/file-storage.js";
import type { PoExtraction } from "./extraction.schema.js";
import { EXTRACTION_PROVIDER } from "./extraction.tokens.js";
import { normalizeAmount } from "@po/shared";
import { validateExtraction } from "./extraction.validation.js";
import type { ExtractionProvider } from "./providers/extraction-provider.interface.js";

export interface ExtractedPoData {
  po: {
    poNumber: string | null;
    orderDate: Date | null;
    year: number | null;
    currency: string | null;
    buyerName: string | null;
    vendorName: string | null;
    subTotal: string | null;
    headerAmount: string | null;
    needsReview: boolean;
    reviewReasons: string[];
    handwrittenNotes: string[];
    rawExtraction: PoExtraction;
    model: string;
  };
  lineItems: {
    position: number;
    lineNo: string | null;
    partNumber: string | null;
    description: string | null;
    quantity: string | null;
    unit: string | null;
    unitPrice: string | null;
    lineTotal: string | null;
    flags: string[];
  }[];
}

/** Runs the AI provider on a PO's stored page images and maps the result to DB-ready values. */
@Injectable()
export class ExtractionService {
  constructor(
    @Inject(EXTRACTION_PROVIDER) private readonly provider: ExtractionProvider,
    private readonly storage: FileStorage,
  ) {}

  async extractFromPages(pageKeys: string[]): Promise<ExtractedPoData> {
    const pages = await Promise.all(
      pageKeys.map(async (key) => ({ data: await this.storage.read(key), mimeType: "image/jpeg" as const })),
    );
    const { extraction, model } = await this.provider.extract(pages);
    return toPoData(extraction, model);
  }
}

export function toPoData(x: PoExtraction, model: string): ExtractedPoData {
  const check = validateExtraction(x);
  return {
    po: {
      poNumber: x.poNumber?.trim() || null,
      orderDate: toOrderDate(x.orderDate, check.year),
      year: check.year,
      currency: x.currency?.trim().toUpperCase() || null,
      buyerName: x.buyerName?.trim() || null,
      vendorName: x.vendorName?.trim() || null,
      subTotal: normalizeAmount(x.subTotal),
      headerAmount: normalizeAmount(x.headerAmount),
      needsReview: check.needsReview,
      reviewReasons: check.reasons,
      handwrittenNotes: x.handwrittenNotes,
      rawExtraction: x,
      model,
    },
    lineItems: toLineItemRows(x.lineItems, check.lineFlags),
  };
}

/** The date column value, only when validation accepted the date (it then derived a year). */
export function toOrderDate(orderDate: string | null, year: number | null): Date | null {
  return year !== null && orderDate ? new Date(`${orderDate}T00:00:00Z`) : null;
}

/** Line items as DB rows, in order, with their check flags. Used after extraction and after edits. */
export function toLineItemRows(items: PoExtraction["lineItems"], lineFlags: string[][]): ExtractedPoData["lineItems"] {
  return items.map((li, i) => ({
    position: i,
    lineNo: li.lineNo,
    partNumber: li.partNumber,
    description: li.description,
    quantity: normalizeAmount(li.quantity),
    unit: li.unit,
    unitPrice: normalizeAmount(li.unitPrice),
    lineTotal: normalizeAmount(li.lineTotal),
    flags: lineFlags[i] ?? [],
  }));
}
