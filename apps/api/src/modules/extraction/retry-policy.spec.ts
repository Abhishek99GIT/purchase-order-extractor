import { describe, expect, it } from "vitest";
import {
  BadOutputError,
  ProviderError,
  QuotaExhaustedError,
  RateLimitError,
} from "./providers/extraction-provider.interface.js";
import { backoffMs, decideRetry } from "./retry-policy.js";

const now = new Date("2026-12-20T16:00:00Z");

describe("decideRetry", () => {
  it("daily quota: wait until after midnight Pacific, refund the attempt, pause everything", () => {
    const d = decideRetry(new QuotaExhaustedError("per day"), 1, 4, now);
    expect(d.status).toBe("WAITING_QUOTA");
    expect(d.failureKind).toBe("QUOTA");
    expect(d.nextAttemptAt?.toISOString()).toBe("2026-12-21T08:01:00.000Z");
    expect(d.refundAttempt).toBe(true);
    expect(d.pauseAllUntil).toEqual(d.nextAttemptAt);
  });

  it("per-minute limit: requeue, honour retry delay, pause everything", () => {
    const d = decideRetry(new RateLimitError("rpm", 120_000), 1, 4, now);
    expect(d.status).toBe("QUEUED");
    expect(d.nextAttemptAt!.getTime() - now.getTime()).toBeGreaterThanOrEqual(120_000);
    expect(d.pauseAllUntil).toBeDefined();
  });

  it("bad output: retry until attempts run out, then fail", () => {
    expect(decideRetry(new BadOutputError("x"), 1, 4, now).status).toBe("QUEUED");
    expect(decideRetry(new BadOutputError("x"), 4, 4, now)).toMatchObject({ status: "FAILED", failureKind: "UNREADABLE" });
  });

  it("4xx provider error fails at once; 5xx retries", () => {
    expect(decideRetry(new ProviderError("bad key", 400), 1, 4, now)).toMatchObject({ status: "FAILED", failureKind: "SERVICE" });
    expect(decideRetry(new ProviderError("server", 503), 1, 4, now).status).toBe("QUEUED");
    expect(decideRetry(new Error("ECONNRESET"), 1, 4, now).status).toBe("QUEUED");
    expect(decideRetry(new Error("ECONNRESET"), 4, 4, now)).toMatchObject({ status: "FAILED", failureKind: "CONNECTION" });
  });
});

describe("backoffMs", () => {
  it("grows with attempts and stays capped", () => {
    expect(backoffMs(1, () => 0)).toBe(7_500);
    expect(backoffMs(1, () => 1)).toBe(15_000);
    expect(backoffMs(3, () => 1)).toBe(60_000);
    expect(backoffMs(30, () => 1)).toBe(600_000);
  });
});
