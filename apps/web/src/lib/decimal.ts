/**
 * Exact decimal helpers for live checks while editing (same rule as the API's validation:
 * BigInt millionths, 0.01 tolerance). The API re-checks on save; this is only for instant feedback.
 */
const SCALE = 1_000_000n;
const TOLERANCE = 10_000n;

export function parseAmount(s: string | null | undefined): bigint | null {
  if (s == null) return null;
  const cleaned = s.replace(/[,\s]/g, "").replace(/[^\d.\-]/g, "");
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(cleaned);
  if (!m) return null;
  const v = BigInt(m[2]!) * SCALE + BigInt(((m[3] ?? "") + "000000").slice(0, 6));
  return m[1] === "-" ? -v : v;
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
