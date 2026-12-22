import type { PoExtraction } from "./extraction.schema.js";

/**
 * Exact decimal arithmetic on amounts, using BigInt in millionths.
 * No JS floats touch money anywhere in validation.
 */
const SCALE = 1_000_000n;
/** Allowed difference when comparing amounts: 0.01 (one paisa/cent), for printed rounding. */
const TOLERANCE = 10_000n;

/** "20,000.00", "₹ 20000", "20000.00 INR" -> millionths; null if not a plain number. */
export function parseAmount(s: string | null | undefined): bigint | null {
  if (s == null) return null;
  const cleaned = s.replace(/[,\s]/g, "").replace(/[^\d.\-]/g, "");
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(cleaned);
  if (!m) return null;
  const [, sign, int, frac = ""] = m;
  const fracPadded = (frac + "000000").slice(0, 6);
  const v = BigInt(int!) * SCALE + BigInt(fracPadded);
  return sign === "-" ? -v : v;
}

export function formatAmount(v: bigint): string {
  const neg = v < 0n;
  const a = neg ? -v : v;
  const int = a / SCALE;
  const frac = (a % SCALE).toString().padStart(6, "0").slice(0, 2);
  return `${neg ? "-" : ""}${int}.${frac}`;
}

/** Full-precision decimal string for the database, e.g. 20000000000n -> "20000", 1234500000n -> "1234.5". */
export function toDecimalString(v: bigint): string {
  const neg = v < 0n;
  const a = neg ? -v : v;
  const frac = (a % SCALE).toString().padStart(6, "0").replace(/0+$/, "");
  return `${neg ? "-" : ""}${a / SCALE}${frac ? `.${frac}` : ""}`;
}

/** Normalises a model/user amount ("20,000.00 INR") to a DB decimal string, or null. */
export function normalizeAmount(s: string | null | undefined): string | null {
  const v = parseAmount(s);
  return v === null ? null : toDecimalString(v);
}

const close =(a: bigint, b: bigint) => (a > b ? a - b : b - a) <= TOLERANCE;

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
      const expected = (qty * price) / SCALE;
      if (!close(expected, total)) {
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
    } else if (value !== null && parseAmount(printedText) !== value) {
      reasons.push(`${label} reads "${printedText}" in photo but was extracted as ${formatAmount(value)}`);
    }
  }
  if (sub === null && header === null) reasons.push("No sub-total or header amount to check against");
  if (lineSum !== null && x.lineItems.length > 0) {
    const ref = sub ?? header;
    if (ref !== null && !close(lineSum, ref)) {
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
