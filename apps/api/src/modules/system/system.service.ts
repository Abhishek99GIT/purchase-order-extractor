import { readFile } from "node:fs/promises";
import path from "node:path";
import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as z from "zod";
import type { Env } from "../../config/env.js";

export const ClientLogSchema = z.object({
  kind: z.string().max(40),
  message: z.string().max(1000),
  stack: z.string().max(4000).optional(),
  url: z.string().max(500).optional(),
  userAgent: z.string().max(300).optional(),
  extra: z.string().max(1000).optional(),
});
export type ClientLog = z.infer<typeof ClientLogSchema>;

/** Written on the PC by phone-link.ps1 (start.bat, network changes); see that script. */
const PhoneLinkFileSchema = z.object({
  enabled: z.boolean(),
  wifiName: z.string().nullable(),
  ip: z.string().nullable(),
  url: z.string().nullable(),
  networkCategory: z.string().nullable(),
  updatedAt: z.string(),
});
export type PhoneLink = z.infer<typeof PhoneLinkFileSchema> & { available: true };

@Injectable()
export class SystemService {
  private readonly logger = new Logger("Browser");

  constructor(private readonly config: ConfigService<Env, true>) {}

  /** Browser errors land in the API log (docker compose logs api / logs.bat). */
  logClientError(entry: ClientLog) {
    const where = [entry.url, entry.userAgent].filter(Boolean).join(" | ");
    this.logger.warn(`[${entry.kind}] ${entry.message}${where ? ` (${where})` : ""}`);
    if (entry.stack) this.logger.warn(entry.stack);
    if (entry.extra) this.logger.warn(`extra: ${entry.extra}`);
  }

  /** The address phones should open, as last detected on the PC; null when the script has not run yet. */
  async phoneLink(): Promise<PhoneLink | { available: false }> {
    const file = path.resolve(this.config.get("PHONE_LINK_FILE", { infer: true }));
    try {
      // The script writes UTF-8 (possibly with a BOM, from Windows PowerShell).
      const raw = (await readFile(file, "utf8")).replace(/^\uFEFF/, "");
      return { available: true, ...PhoneLinkFileSchema.parse(JSON.parse(raw)) };
    } catch {
      return { available: false };
    }
  }
}
