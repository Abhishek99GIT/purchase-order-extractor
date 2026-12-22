import { ConflictException } from "@nestjs/common";
import { describe, expect, it } from "vitest";
import { PoStatus } from "../../generated/prisma/enums.js";
import { assertTransition, canTransition } from "./po-status.js";

describe("PO status machine", () => {
  it("allows the normal flow", () => {
    expect(canTransition(PoStatus.DRAFT, PoStatus.QUEUED)).toBe(true);
    expect(canTransition(PoStatus.QUEUED, PoStatus.PROCESSING)).toBe(true);
    expect(canTransition(PoStatus.PROCESSING, PoStatus.NEEDS_REVIEW)).toBe(true);
    expect(canTransition(PoStatus.NEEDS_REVIEW, PoStatus.APPROVED)).toBe(true);
  });

  it("allows retries and quota waits", () => {
    expect(canTransition(PoStatus.PROCESSING, PoStatus.WAITING_QUOTA)).toBe(true);
    expect(canTransition(PoStatus.WAITING_QUOTA, PoStatus.PROCESSING)).toBe(true);
    expect(canTransition(PoStatus.FAILED, PoStatus.QUEUED)).toBe(true);
  });

  it("rejects skipping steps", () => {
    expect(canTransition(PoStatus.DRAFT, PoStatus.APPROVED)).toBe(false);
    expect(canTransition(PoStatus.QUEUED, PoStatus.APPROVED)).toBe(false);
    expect(canTransition(PoStatus.APPROVED, PoStatus.QUEUED)).toBe(false);
    expect(() => assertTransition(PoStatus.DRAFT, PoStatus.APPROVED)).toThrow(ConflictException);
  });

  it("treats staying in the same state as allowed", () => {
    expect(canTransition(PoStatus.QUEUED, PoStatus.QUEUED)).toBe(true);
  });
});
