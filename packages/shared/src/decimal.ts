/**
 * Exact decimal arithmetic on money and quantities, using BigInt in millionths.
 * No JS floats touch amounts anywhere. Used by the API (validation, storage) and the web app
 * (live checks while editing), so both always agree.
 */
export const SCALE = 1_000_000n;
/** Allowed difference when comparing amounts: 0.01 (one paisa/cent), for printed rounding. */
export const TOLERANCE = 10_000n;

/**
 * Strict on purpose: a typo must not turn into a different number ("2O000" with a letter O was
 * once read as 2000). Allowed: thousands separators in proper groups (20,000 / 1,00,000 / 12 345),
 * a currency mark before or after (₹, $, Rs., INR, USD...) and an Indian "/-" ending.
 * Rejected: letters inside the number, ambiguous "1,23", European "1.000,50".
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

/** Millionths -> "1234.50" (two decimals, no grouping), e.g. for messages and totals. */
export function formatAmount(v: bigint): string {
  const neg = v < 0n;
  const a = neg ? -v : v;
  const frac = (a % SCALE).toString().padStart(6, "0").slice(0, 2);
  return `${neg ? "-" : ""}${a / SCALE}.${frac}`;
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

export const amountsClose = (a: bigint, b: bigint): boolean => (a > b ? a - b : b - a) <= TOLERANCE;

/** Expected line total (quantity x unit price), in millionths. */
export const lineTotalOf = (qty: bigint, price: bigint): bigint => (qty * price) / SCALE;

/** For the editor's "Check" column: null when consistent, "incomplete", or "expected <amount>". */
export function lineProblem(qty: string | null, price: string | null, total: string | null): string | null {
  const q = parseAmount(qty);
  const p = parseAmount(price);
  const t = parseAmount(total);
  if (q === null || p === null || t === null) return "incomplete";
  const expected = lineTotalOf(q, p);
  return amountsClose(expected, t) ? null : `expected ${formatAmount(expected)}`;
}

/** Sum of amounts, or null if any is missing or not a number. */
export function sumAmounts(values: (string | null)[]): bigint | null {
  let sum = 0n;
  for (const v of values) {
    const p = parseAmount(v);
    if (p === null) return null;
    sum += p;
  }
  return sum;
}
