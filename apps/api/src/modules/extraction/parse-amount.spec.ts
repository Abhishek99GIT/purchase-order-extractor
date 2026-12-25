import { describe, expect, it } from "vitest";
// The web app keeps an identical copy for live checks while editing; both must agree.
import { parseAmount as webParseAmount } from "../../../../web/src/lib/decimal.js";
import { parseAmount } from "./extraction.validation.js";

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

describe.each([
  ["api", parseAmount],
  ["web", webParseAmount],
])("parseAmount (%s copy)", (_name, parse) => {
  it.each(accepted)("reads %j", (input, expected) => {
    expect(parse(input)).toBe(expected);
  });
  it.each(rejected)("refuses %j", (input) => {
    expect(parse(input)).toBeNull();
  });
  it("treats null and undefined as missing", () => {
    expect(parse(null)).toBeNull();
    expect(parse(undefined)).toBeNull();
  });
});
