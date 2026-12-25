import { amountsClose, formatAmount, lineTotalOf, parseAmount, TOLERANCE } from "@po/shared";
import type { PoExtraction } from "./extraction.schema.js";

export interface ValidationResult {
  needsReview: boolean;
  reasons: string[];
  /** Per line item (index-aligned with extraction.lineItems). */
  lineFlags: string[][];
  /** Year derived from orderDate, or null. */
  year: number | null;
}

export function validateExtraction(x: PoExtraction): ValidationResult {
  const reasons: string[] = [];
  const lineFlags: string[][] = x.lineItems.map(() => []);

  if (!x.poNumber?.trim()) reasons.push("PO number missing");

  let year: number | null = null;
  if (!x.orderDate) {
    reasons.push("Order date missing");
  } else {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(x.orderDate);
    const d = m ? new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!)) : null;
    if (!m || !d || d.getUTCMonth() !== +m[2]! - 1 || d.getUTCDate() !== +m[3]!) {
      reasons.push(`Order date not a valid date: "${x.orderDate}"`);
    } else {
      year = +m[1]!;
    }
  }

  if (x.lineItems.length === 0) reasons.push("No line items found");

  let lineSum: bigint | null = 0n;
  x.lineItems.forEach((li, i) => {
    const qty = parseAmount(li.quantity);
    const price = parseAmount(li.unitPrice);
    const total = parseAmount(li.lineTotal);
    if (qty === null) lineFlags[i]!.push("quantity missing");
    if (price === null) lineFlags[i]!.push("unit price missing");
    if (total === null) lineFlags[i]!.push("line total missing");
    if (qty !== null && price !== null && total !== null) {
      const expected = lineTotalOf(qty, price);
      if (!amountsClose(expected, total)) {
        lineFlags[i]!.push(`qty x unit price = ${formatAmount(expected)}, but line total is ${formatAmount(total)}`);
      }
    }
    lineSum = total === null || lineSum === null ? null : lineSum + total;
  });
  lineFlags.forEach((f, i) => {
    if (f.length) reasons.push(`Line ${x.lineItems[i]?.lineNo ?? i + 1}: ${f.join("; ")}`);
  });

  const sub = parseAmount(x.subTotal);
  const header = parseAmount(x.headerAmount);

  // The model must transcribe totals literally; a "?" or a mismatch with the parsed value
  // means the number was not fully read (and may have been filled in from other fields).
  for (const [label, printedText, value] of [
    ["Sub-total", x.subTotalPrinted, sub],
    ["Header amount", x.headerAmountPrinted, header],
  ] as const) {
    if (printedText == null) continue;
    if (printedText.includes("?")) {
      reasons.push(`${label} only partly legible in photo: "${printedText}"`);
      continue;
    }
    // Printed text in a format the parser refuses (unusual layout) is not compared, only real mismatches.
    const printed = parseAmount(printedText);
    if (value !== null && printed !== null && printed !== value) {
      reasons.push(`${label} reads "${printedText}" in photo but was extracted as ${formatAmount(value)}`);
    }
  }
  if (sub === null && header === null) reasons.push("No sub-total or header amount to check against");
  if (lineSum !== null && x.lineItems.length > 0) {
    const ref = sub ?? header;
    if (ref !== null && !amountsClose(lineSum, ref)) {
      reasons.push(`Line totals sum to ${formatAmount(lineSum)}, but ${sub !== null ? "sub-total" : "header amount"} is ${formatAmount(ref)}`);
    }
  }
  // A header total may legitimately include taxes, so only flag when it is smaller than the sub-total.
  if (sub !== null && header !== null && header < sub - TOLERANCE) {
    reasons.push(`Header amount ${formatAmount(header)} is less than sub-total ${formatAmount(sub)}`);
  }

  if (x.unreadableFields.length) reasons.push(`Unreadable: ${x.unreadableFields.join(", ")}`);

  return { needsReview: reasons.length > 0, reasons, lineFlags, year };
}
