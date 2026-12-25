import { describe, expect, it } from "vitest";
import type { PoExtraction } from "./extraction.schema.js";
import { formatAmount, normalizeAmount, parseAmount } from "@po/shared";
import { validateExtraction } from "./extraction.validation.js";

const good: PoExtraction = {
  poNumber: "4500098765",
  orderDate: "2025-12-08",
  orderDateLabel: "Order submitted on",
  currency: "INR",
  buyerName: "Example Buyer Pvt Ltd",
  vendorName: "Sample Supplies",
  lineItems: [
    { lineNo: "1", partNumber: null, description: "Freight charges", quantity: "1", unit: "EA", unitPrice: "20000.00", lineTotal: "20000.00" },
  ],
  subTotalPrinted: "20,000.00 INR",
  subTotal: "20000.00",
  headerAmountPrinted: "20,000.00 INR",
  headerAmount: "20000.00",
  unreadableFields: [],
  handwrittenNotes: ["3412.80 ? 625"],
};

describe("parseAmount", () => {
  it("handles commas, currency and decimals", () => {
    expect(parseAmount("20,000.00 INR")).toBe(20_000_000_000n);
    expect(parseAmount("₹ 1,234.5")).toBe(1_234_500_000n);
    expect(parseAmount("0.1")).toBe(100_000n);
    expect(parseAmount(null)).toBeNull();
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount("1.2.3")).toBeNull();
  });
  it("normalises to DB decimal strings", () => {
    expect(normalizeAmount("20,000.00 INR")).toBe("20000");
    expect(normalizeAmount("1,234.50")).toBe("1234.5");
    expect(normalizeAmount("-0.125")).toBe("-0.125");
    expect(normalizeAmount("n/a")).toBeNull();
  });
  it("is exact where floats are not", () => {
    expect(formatAmount(parseAmount("0.1")! + parseAmount("0.2")!)).toBe("0.30");
  });
});

describe("validateExtraction", () => {
  it("passes a consistent PO and derives the year", () => {
    const r = validateExtraction(good);
    expect(r.reasons).toEqual([]);
    expect(r.needsReview).toBe(false);
    expect(r.year).toBe(2025);
  });

  it("flags qty x price != line total", () => {
    const r = validateExtraction({ ...good, lineItems: [{ ...good.lineItems[0]!, quantity: "2" }] });
    expect(r.needsReview).toBe(true);
    expect(r.lineFlags[0]![0]).toContain("40000.00");
  });

  it("flags line sum != sub-total", () => {
    const r = validateExtraction({ ...good, subTotal: "21000.00" });
    expect(r.reasons.some((x) => x.includes("sub-total is 21000.00"))).toBe(true);
  });

  it("allows 1 paisa rounding", () => {
    const r = validateExtraction({
      ...good,
      lineItems: [{ ...good.lineItems[0]!, quantity: "3", unitPrice: "33.333", lineTotal: "100.00" }],
      subTotalPrinted: "100.00",
      subTotal: "100.00",
      headerAmountPrinted: "100.00",
      headerAmount: "100.00",
    });
    expect(r.needsReview).toBe(false);
  });

  it("flags missing fields, bad dates and unreadable fields", () => {
    const r = validateExtraction({ ...good, poNumber: null, orderDate: "2025-02-30", unreadableFields: ["subTotal"] });
    expect(r.reasons).toEqual(
      expect.arrayContaining(["PO number missing", 'Order date not a valid date: "2025-02-30"', "Unreadable: subTotal"]),
    );
    expect(r.year).toBeNull();
  });

  it("uses header amount when sub-total is missing, and allows header > sub-total (taxes)", () => {
    expect(validateExtraction({ ...good, subTotalPrinted: null, subTotal: null }).needsReview).toBe(false);
    expect(
      validateExtraction({ ...good, headerAmountPrinted: "23,600.00", headerAmount: "23600.00" }).needsReview,
    ).toBe(false);
    expect(validateExtraction({ ...good, headerAmountPrinted: "100.00", headerAmount: "100.00" }).needsReview).toBe(true);
  });

  it("flags totals that were not fully legible or do not match their transcription", () => {
    const partly = validateExtraction({ ...good, subTotalPrinted: "?1,000.00 INR" });
    expect(partly.reasons).toContain('Sub-total only partly legible in photo: "?1,000.00 INR"');
    const mismatch = validateExtraction({ ...good, subTotalPrinted: "1,000.00" });
    expect(mismatch.reasons[0]).toContain("extracted as 20000.00");
  });

  it("flags a PO with no line items", () => {
    expect(validateExtraction({ ...good, lineItems: [] }).reasons).toContain("No line items found");
  });
});
