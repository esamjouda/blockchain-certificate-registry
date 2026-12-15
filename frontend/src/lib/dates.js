/**
 * Graduation-date conversion.
 *
 * The hash includes graduationDate as a uint64 Unix timestamp, so Issue and
 * Verify MUST convert a picked date to a timestamp identically or verification
 * fails. Both pages import these two functions; neither does its own date math.
 *
 * UTC midnight is used deliberately: local-timezone midnight would produce a
 * different timestamp for a verifier in a different timezone than the issuer,
 * which would silently break verification across borders — precisely the
 * situation this system exists to serve.
 */

/** "2026-09-26" -> "1790380800" (UTC midnight). Returns "" for empty input. */
export function dateToTimestamp(isoDate) {
  if (!isoDate) return "";
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  return Number.isNaN(ms) ? "" : String(Math.floor(ms / 1000));
}

/** "1790380800" -> "2026-09-26". Returns "" for empty/invalid input. */
export function timestampToDate(timestamp) {
  if (timestamp === "" || timestamp === null || timestamp === undefined) return "";
  const n = Number(timestamp);
  if (!Number.isFinite(n) || n < 0) return "";
  return new Date(n * 1000).toISOString().slice(0, 10);
}

/** Human-readable, timezone-stable rendering for display and PDFs. */
export function formatTimestamp(timestamp) {
  const iso = timestampToDate(timestamp);
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}
