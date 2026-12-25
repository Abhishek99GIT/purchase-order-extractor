/**
 * Exact decimal helpers for live checks while editing (same rule as the API's validation:
 * BigInt millionths, 0.01 tolerance). The API re-checks on save; this is only for instant feedback.
 */
const SCALE = 1_000_000n;
const TOLERANCE = 10_000n;

/**
 * Strict on purpose: a typo must not turn into a different number ("2O000" with a letter O was
 * once read as 2000). Allowed: thousands separators in proper groups (20,000 / 1,00,000 / 12 345),
 * a currency mark before or after (₹, $, Rs., INR, USD...) and an Indian "/-" ending.
 * Rejected: letters inside the number, ambiguous "1,23", European "1.000,50".
 * Same code as apps/api/src/modules/extraction/extraction.validation.ts (a spec checks both).
 */
const CURRENCY = String.raw`(?:US\$|Rs\.?|[₹$€£¥]|INR|USD|EUR|GBP|AED|SGD|JPY|CNY|AUD|CAD|CHF)`;
const NUMBER = String.raw`(\d{1,3}(?:[,\s]\d{3})+|\d{1,2}(?:[,\s]\d{2})*[,\s]\d{3}|\d+)(?:\.(\d+))?`;
const AMOUNT = new RegExp(
  String.raw`^(-)?\s*(?:${CURRENCY}\s*)?(-)?\s*${NUMBER}\s*(?:\/[-=])?\s*(?:${CURRENCY})?\s*(?:\/[-=])?$`,
  "i",
);

/** "20,000.00", "₹ 20000", "20000.00 INR", "Rs. 20,000/-" -> millionths; null if not clearly one number. */
export function parseAmount(s: string | null | undefined): bigint | null {
  if (s == null) return null;
  const m = AMOUNT.exec(s.trim());
  if (!m || (m[1] && m[2])) return null;
  const int = m[3]!.replace(/[,\s]/g, "");
  const fracPadded = ((m[4] ?? "") + "000000").slice(0, 6);
  const v = BigInt(int) * SCALE + BigInt(fracPadded);
  return m[1] || m[2] ? -v : v;
}

export function toPlain(v: bigint): string {
  const neg = v < 0n;
  const a = neg ? -v : v;
  const frac = (a % SCALE).toString().padStart(6, "0").slice(0, 2);
  return `${neg ? "-" : ""}${a / SCALE}.${frac}`;
}

export const amountsClose = (a: bigint, b: bigint) => (a > b ? a - b : b - a) <= TOLERANCE;

/** null when the line is consistent or cannot be checked; otherwise the problem. */
export function lineProblem(qty: string | null, price: string | null, total: string | null): string | null {
  const q = parseAmount(qty);
  const p = parseAmount(price);
  const t = parseAmount(total);
  if (q === null || p === null || t === null) return "incomplete";
  const expected = (q * p) / SCALE;
  return amountsClose(expected, t) ? null : `expected ${toPlain(expected)}`;
}

export function sumAmounts(values: (string | null)[]): bigint | null {
  let sum = 0n;
  for (const v of values) {
    const p = parseAmount(v);
    if (p === null) return null;
    sum += p;
  }
  return sum;
}
