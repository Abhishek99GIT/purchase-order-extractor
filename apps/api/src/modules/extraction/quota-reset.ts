const PT = "America/Los_Angeles";

/** Minutes east of UTC for `zone` at instant `at` (e.g. -480 for PST, -420 for PDT). */
function offsetMinutes(at: Date, zone: string): number {
  const part = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName")?.value; // "GMT-08:00" or "GMT"
  const m = /GMT([+-])(\d{2}):(\d{2})/.exec(part ?? "");
  if (!m) return 0;
  const mins = Number(m[2]) * 60 + Number(m[3]);
  return m[1] === "-" ? -mins : mins;
}

/**
 * The next midnight in Pacific time, when Gemini daily (RPD) quotas reset.
 * DST-safe: the offset is re-checked at the candidate instant.
 */
export function nextPacificMidnight(now: Date = new Date()): Date {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: PT, year: "numeric", month: "2-digit", day: "2-digit" })
    .format(now)
    .split("-")
    .map(Number) as [number, number, number];
  // Midnight that starts the next Pacific calendar day, expressed as a UTC wall time.
  const wallUtc = Date.UTC(ymd[0], ymd[1] - 1, ymd[2] + 1, 0, 0, 0);
  let candidate = new Date(wallUtc - offsetMinutes(now, PT) * 60_000);
  const corrected = new Date(wallUtc - offsetMinutes(candidate, PT) * 60_000);
  if (corrected.getTime() !== candidate.getTime()) candidate = corrected;
  return candidate;
}
