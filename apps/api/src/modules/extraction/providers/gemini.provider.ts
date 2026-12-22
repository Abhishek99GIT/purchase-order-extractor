import { GoogleGenAI } from "@google/genai";
import * as z from "zod";
import { EXTRACTION_PROMPT } from "../extraction.prompt.js";
import { PoExtractionSchema } from "../extraction.schema.js";
import {
  BadOutputError,
  ProviderError,
  QuotaExhaustedError,
  RateLimitError,
  type ExtractionProvider,
  type ExtractionResult,
  type PageImage,
} from "./extraction-provider.interface.js";

export interface GeminiProviderOptions {
  apiKey: string;
  model: string;
}

export class GeminiProvider implements ExtractionProvider {
  private readonly ai: GoogleGenAI;
  private readonly jsonSchema = z.toJSONSchema(PoExtractionSchema);

  constructor(private readonly opts: GeminiProviderOptions) {
    this.ai = new GoogleGenAI({ apiKey: opts.apiKey });
  }

  async extract(pages: PageImage[]): Promise<ExtractionResult> {
    if (pages.length === 0) throw new ProviderError("No pages to extract");

    let interaction;
    try {
      interaction = await this.ai.interactions.create({
        model: this.opts.model,
        store: false, // never keep PO data on Google's side
        system_instruction: EXTRACTION_PROMPT,
        input: [
          { type: "text", text: `Extract this purchase order. ${pages.length} page image(s) follow.` },
          ...pages.map((p) => ({
            type: "image" as const,
            data: p.data.toString("base64"),
            mime_type: p.mimeType,
            resolution: "high" as const,
          })),
        ],
        response_format: { type: "text", mime_type: "application/json", schema: this.jsonSchema },
      });
    } catch (err) {
      throw mapGeminiError(err);
    }

    const raw = interaction.output_text ?? "";
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      throw new BadOutputError("Model output is not valid JSON", raw);
    }
    const parsed = PoExtractionSchema.safeParse(json);
    if (!parsed.success) {
      throw new BadOutputError(`Model output failed schema: ${z.prettifyError(parsed.error)}`, raw);
    }
    return { extraction: parsed.data, model: this.opts.model, raw };
  }
}

/**
 * Maps SDK errors to the app's own errors.
 * Telling daily (RPD) from per-minute 429s relies on the error text mentioning a
 * per-day quota. UNVERIFIED against a real daily-quota error; re-check when one is seen.
 */
export function mapGeminiError(err: unknown): Error {
  const e = err as { statusCode?: number; status?: number; message?: string; body?: string };
  const status = e?.statusCode ?? e?.status;
  const text = `${e?.message ?? ""} ${e?.body ?? ""}`;

  if (status === 429) {
    if (/per[\s_-]?day|PerDay|daily/i.test(text)) {
      return new QuotaExhaustedError(text.trim().slice(0, 500));
    }
    const m = text.match(/retry(?:Delay)?["'\s:]+in?\s*"?(\d+(?:\.\d+)?)s/i);
    const retryAfterMs = m?.[1] ? Math.ceil(Number(m[1]) * 1000) : undefined;
    return new RateLimitError(text.trim().slice(0, 500), retryAfterMs);
  }
  return new ProviderError(text.trim().slice(0, 500) || String(err), status);
}
