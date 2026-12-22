/** "2025-12-08T00:00:00.000Z" -> "08 Dec 2025" (dates are stored as calendar dates in UTC). */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

/** Formats a decimal string for display with Indian grouping, without converting through floats. */
export function formatAmount(value: string | null | undefined, currency?: string | null): string {
  if (value == null || value === "") return "";
  const neg = value.startsWith("-");
  const [int = "0", frac = ""] = (neg ? value.slice(1) : value).split(".");
  const last3 = int.slice(-3);
  const rest = int.slice(0, -3);
  const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${last3}` : last3;
  const decimals = (frac + "00").slice(0, Math.max(2, frac.replace(/0+$/, "").length));
  return `${neg ? "-" : ""}${grouped}.${decimals}${currency ? ` ${currency}` : ""}`;
}
