import * as z from "zod";

const bool = z.enum(["true", "false"]).transform((v) => v === "true");

export const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  GEMINI_API_KEY: z.string().min(1),
  GEMINI_MODEL: z.string().min(1).default("gemini-3.5-flash-lite"),
  API_PORT: z.coerce.number().int().positive().default(4000),
  /** 127.0.0.1 = this PC only. Docker sets 0.0.0.0 so the web container can reach it (port not published). */
  API_HOST: z.string().min(1).default("127.0.0.1"),
  UPLOADS_DIR: z.string().min(1).default("../../data/uploads"),
  MAX_UPLOAD_MB: z.coerce.number().positive().default(20),
  /** Phone link info written by phone-link.ps1 on the PC. Docker mounts it at /data/network. */
  PHONE_LINK_FILE: z.string().min(1).default("../../data/network/phone.json"),
  WORKER_ENABLED: bool.default(true),
  WORKER_MIN_INTERVAL_MS: z.coerce.number().int().min(0).default(6000),
  WORKER_POLL_MS: z.coerce.number().int().min(100).default(2000),
  WORKER_MAX_ATTEMPTS: z.coerce.number().int().min(1).default(4),
});

export type Env = z.infer<typeof EnvSchema>;

/** Used by ConfigModule: fail fast at startup with a readable message. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = EnvSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
