import { describe, expect, it } from "vitest";
import { formatAmount, lineProblem, normalizeAmount, parseAmount, sumAmounts } from "./decimal.js";

const M = 1_000_000n;

const accepted: [string, bigint][] = [
  ["20000", 20_000n * M],
  ["20000.00", 20_000n * M],
  ["20,000.00", 20_000n * M],
  ["1,00,000", 100_000n * M],
  ["12,34,567.50", 1_234_567n * M + 500_000n],
  ["12 345.6", 12_345n * M + 600_000n],
  ["₹ 1,234.5", 1_234n * M + 500_000n],
  ["₹20,000", 20_000n * M],
  ["Rs. 20,000/-", 20_000n * M],
  ["rs 500", 500n * M],
  ["20,000.00 INR", 20_000n * M],
  ["USD 1,200", 1_200n * M],
  ["US$1,200.99", 1_200n * M + 990_000n],
  ["-0.125", -125_000n],
  ["-₹ 50", -50n * M],
  ["0.1", 100_000n],
  ["  42  ", 42n * M],
];

const rejected = [
  "2O000", // letter O typed for a zero
  "2OOO",
  "1O0",
  "1.000,50", // European format: would be read 1000x too small
  "1,23", // decimal comma or bad grouping: ambiguous
  "1,2345",
  "1.2.3",
  "abc",
  "n/a",
  "",
  "-",
  "12abc",
  "--5",
  "-₹-5",
  "20000 rupees",
];

describe("parseAmount", () => {
  it.each(accepted)("reads %j", (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });
  it.each(rejected)("refuses %j", (input) => {
    expect(parseAmount(input)).toBeNull();
  });
  it("treats null and undefined as missing", () => {
    expect(parseAmount(null)).toBeNull();
    expect(parseAmount(undefined)).toBeNull();
  });
});

describe("amount helpers", () => {
  it("normalises to DB decimal strings", () => {
    expect(normalizeAmount("20,000.00 INR")).toBe("20000");
    expect(normalizeAmount("1,234.50")).toBe("1234.5");
    expect(normalizeAmount("-0.125")).toBe("-0.125");
    expect(normalizeAmount("n/a")).toBeNull();
  });
  it("is exact where floats are not", () => {
    expect(formatAmount(parseAmount("0.1")! + parseAmount("0.2")!)).toBe("0.30");
  });
  it("checks a line and sums totals", () => {
    expect(lineProblem("2", "5,000.00", "10000")).toBeNull();
    expect(lineProblem("2", "5000", "9000")).toBe("expected 10000.00");
    expect(lineProblem("2", null, "10000")).toBe("incomplete");
    expect(sumAmounts(["0.10", "0.20"])).toBe(300_000n);
    expect(sumAmounts(["1", null])).toBeNull();
  });
});
