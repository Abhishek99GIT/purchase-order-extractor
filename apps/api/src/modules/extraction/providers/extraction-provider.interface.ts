import type { PoExtraction } from "../extraction.schema.js";

export interface PageImage {
  data: Buffer;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
}

export interface ExtractionResult {
  extraction: PoExtraction;
  model: string;
  raw: string;
}

/** Every AI adapter implements this; nothing outside an adapter sees provider SDKs or errors. */
export interface ExtractionProvider {
  extract(pages: PageImage[]): Promise<ExtractionResult>;
}

/** Per-minute limit hit: safe to retry after `retryAfterMs`. */
export class RateLimitError extends Error {
  constructor(message: string, readonly retryAfterMs?: number) {
    super(message);
    this.name = "RateLimitError";
  }
}

/** Daily quota exhausted: do not retry until the quota resets. */
export class QuotaExhaustedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QuotaExhaustedError";
  }
}

/** The model answered, but not with valid data for our schema. */
export class BadOutputError extends Error {
  constructor(message: string, readonly raw?: string) {
    super(message);
    this.name = "BadOutputError";
  }
}

/** Anything else (network, 5xx, invalid request). */
export class ProviderError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "ProviderError";
  }
}
