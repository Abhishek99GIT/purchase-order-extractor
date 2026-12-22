import { ConflictException } from "@nestjs/common";
import { PoStatus } from "../../generated/prisma/enums.js";

/** Every allowed status change. Anything else is a bug or a stale client, and is rejected. */
const TRANSITIONS: Record<PoStatus, readonly PoStatus[]> = {
  DRAFT: [PoStatus.QUEUED],
  QUEUED: [PoStatus.PROCESSING],
  // PROCESSING -> QUEUED: per-minute rate limit or transient error, retried later.
  PROCESSING: [PoStatus.NEEDS_REVIEW, PoStatus.FAILED, PoStatus.WAITING_QUOTA, PoStatus.QUEUED],
  WAITING_QUOTA: [PoStatus.PROCESSING, PoStatus.QUEUED],
  // FAILED -> NEEDS_REVIEW: the user typed the data in by hand.
  FAILED: [PoStatus.QUEUED, PoStatus.NEEDS_REVIEW],
  NEEDS_REVIEW: [PoStatus.APPROVED, PoStatus.QUEUED],
  APPROVED: [PoStatus.NEEDS_REVIEW],
};

export function canTransition(from: PoStatus, to: PoStatus): boolean {
  return from === to || TRANSITIONS[from].includes(to);
}

export function assertTransition(from: PoStatus, to: PoStatus): void {
  if (!canTransition(from, to)) {
    throw new ConflictException(`Cannot change a purchase order from ${from} to ${to}`);
  }
}

/** Pages can only change while no extraction is running and the PO is not approved. */
export const PAGE_EDITABLE: readonly PoStatus[] = [
  PoStatus.DRAFT,
  PoStatus.FAILED,
  PoStatus.NEEDS_REVIEW,
  PoStatus.WAITING_QUOTA,
];

/** Extracted data can be edited by hand in these states. */
export const DATA_EDITABLE: readonly PoStatus[] = [PoStatus.NEEDS_REVIEW, PoStatus.APPROVED, PoStatus.FAILED];
