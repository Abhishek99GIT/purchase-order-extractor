import { FailureKind, PoStatus } from "../../generated/prisma/enums.js";
import {
  BadOutputError,
  ProviderError,
  QuotaExhaustedError,
  RateLimitError,
} from "./providers/extraction-provider.interface.js";
import { nextPacificMidnight } from "./quota-reset.js";

export interface RetryDecision {
  status: typeof PoStatus.QUEUED | typeof PoStatus.FAILED | typeof PoStatus.WAITING_QUOTA;
  nextAttemptAt: Date | null;
  lastError: string;
  /** Plain-language category the UI shows if this ends the attempt. */
  failureKind: FailureKind;
  /** Quota waits do not use up one of the PO's attempts. */
  refundAttempt: boolean;
  /** Pause ALL extraction until this time (daily quota is per project, not per PO). */
  pauseAllUntil?: Date;
}

const BASE_DELAY_MS = 15_000;
const MAX_DELAY_MS = 10 * 60_000;

/** Exponential backoff with full jitter: random in [base/2, base * 2^(attempt-1)], capped. */
export function backoffMs(attempt: number, random = Math.random): number {
  const ceiling = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** Math.max(0, attempt - 1));
  return Math.round(BASE_DELAY_MS / 2 + random() * (ceiling - BASE_DELAY_MS / 2));
}

/**
 * What to do after an extraction attempt failed.
 * `attempts` already includes the attempt that just failed.
 */
export function decideRetry(err: unknown, attempts: number, maxAttempts: number, now = new Date()): RetryDecision {
  const message = err instanceof Error ? `${err.name}: ${err.message}` : String(err);

  if (err instanceof QuotaExhaustedError) {
    // One minute after the reset, to be safe about clock differences.
    const resume = new Date(nextPacificMidnight(now).getTime() + 60_000);
    return {
      status: PoStatus.WAITING_QUOTA,
      nextAttemptAt: resume,
      lastError: message,
      failureKind: FailureKind.QUOTA,
      refundAttempt: true,
      pauseAllUntil: resume,
    };
  }

  // Invalid request (bad key, bad model name, image rejected): retrying will not help.
  const permanent = err instanceof ProviderError && err.status !== undefined && err.status >= 400 && err.status < 500;
  const failureKind = permanent
    ? FailureKind.SERVICE
    : err instanceof BadOutputError
      ? FailureKind.UNREADABLE
      : FailureKind.CONNECTION;
  if (permanent || attempts >= maxAttempts) {
    return { status: PoStatus.FAILED, nextAttemptAt: null, lastError: message, failureKind, refundAttempt: false };
  }

  let delay = backoffMs(attempts);
  if (err instanceof RateLimitError && err.retryAfterMs !== undefined) delay = Math.max(delay, err.retryAfterMs);
  const decision: RetryDecision = {
    status: PoStatus.QUEUED,
    nextAttemptAt: new Date(now.getTime() + delay),
    lastError: message,
    failureKind,
    refundAttempt: false,
  };
  // A per-minute limit affects every PO, so hold the whole worker too.
  if (err instanceof RateLimitError) decision.pauseAllUntil = decision.nextAttemptAt!;
  return decision;
}
