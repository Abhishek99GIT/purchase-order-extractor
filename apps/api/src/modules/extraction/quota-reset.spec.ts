import { describe, expect, it } from "vitest";
import { nextPacificMidnight } from "./quota-reset.js";

describe("nextPacificMidnight", () => {
  it("winter (PST, UTC-8)", () => {
    // 2026-12-20 16:00 UTC = 08:00 PST -> next midnight PST = 2026-12-21 08:00 UTC
    expect(nextPacificMidnight(new Date("2026-12-20T16:00:00Z")).toISOString()).toBe("2026-12-21T08:00:00.000Z");
  });

  it("summer (PDT, UTC-7)", () => {
    expect(nextPacificMidnight(new Date("2026-07-01T12:00:00Z")).toISOString()).toBe("2026-07-02T07:00:00.000Z");
  });

  it("just before midnight PT", () => {
    // 2026-12-21 07:59 UTC = 23:59 PST on the 20th
    expect(nextPacificMidnight(new Date("2026-12-21T07:59:00Z")).toISOString()).toBe("2026-12-21T08:00:00.000Z");
  });

  it("across the spring-forward day (2026-03-08)", () => {
    // 2026-03-08 09:00 UTC = 01:00 PST; DST starts at 02:00; next midnight is 2026-03-09 00:00 PDT = 07:00 UTC
    expect(nextPacificMidnight(new Date("2026-03-08T09:00:00Z")).toISOString()).toBe("2026-03-09T07:00:00.000Z");
  });

  it("across the fall-back day (2026-11-01)", () => {
    // 2026-11-01 08:30 UTC = 01:30 PDT; next midnight is 2026-11-02 00:00 PST = 08:00 UTC
    expect(nextPacificMidnight(new Date("2026-11-01T08:30:00Z")).toISOString()).toBe("2026-11-02T08:00:00.000Z");
  });
});
