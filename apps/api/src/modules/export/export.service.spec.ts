import { describe, expect, it } from "vitest";
import { lineItemText } from "./export.service.js";

const line = {
  partNumber: null,
  description: "Hydraulic pump",
  quantity: "2",
  unit: "EA",
  unitPrice: "5000",
  lineTotal: "10000",
};

describe("lineItemText", () => {
  it("writes a full line with grouped amounts", () => {
    expect(lineItemText(line)).toBe("Hydraulic pump - 2 EA x 5,000.00 = 10,000.00");
  });

  it("puts the part number first", () => {
    expect(lineItemText({ ...line, partNumber: "ABC-1" })).toBe("[ABC-1] Hydraulic pump - 2 EA x 5,000.00 = 10,000.00");
  });

  it("leaves out missing parts instead of guessing", () => {
    expect(lineItemText({ ...line, unitPrice: null })).toBe("Hydraulic pump - 2 EA = 10,000.00");
    expect(lineItemText({ ...line, quantity: null, unit: null })).toBe("Hydraulic pump - @ 5,000.00 = 10,000.00");
    expect(lineItemText({ ...line, quantity: null, unitPrice: null, lineTotal: null })).toBe("Hydraulic pump");
    expect(lineItemText({ ...line, description: null })).toBe("(no description) - 2 EA x 5,000.00 = 10,000.00");
  });

  it("keeps fractional quantities and paise", () => {
    expect(lineItemText({ ...line, quantity: "2.5", unit: "KG", unitPrice: "1234567.5", lineTotal: "3086418.75" })).toBe(
      "Hydraulic pump - 2.5 KG x 1,234,567.50 = 3,086,418.75",
    );
  });
});
