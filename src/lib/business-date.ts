/**
 * Business dates are calendar dates in Asia/Manila (UTC+8, no DST).
 * Timestamps are stored in UTC; business_date is derived from the instant at insert.
 */
export const STORE_TIME_ZONE = "Asia/Manila";

const dateFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: STORE_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** ISO calendar date "YYYY-MM-DD" in Manila for the given instant. */
export function businessDateOf(instant: Date): string {
  return dateFmt.format(instant);
}

/** Parse "YYYY-MM-DD" to its parts, validating it. */
export function parseIsoDate(iso: string): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new Error(`Invalid ISO date: ${iso}`);
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
    throw new Error(`Invalid ISO date: ${iso}`);
  }
  return { y, m, d };
}

/** Day of week for a calendar date: 0 = Sunday … 6 = Saturday. */
export function dayOfWeek(iso: string): number {
  const { y, m, d } = parseIsoDate(iso);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addDays(iso: string, days: number): string {
  const { y, m, d } = parseIsoDate(iso);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** Monday of the (Monday–Sunday) week containing the date. */
export function weekStart(iso: string): string {
  return addDays(iso, -((dayOfWeek(iso) + 6) % 7));
}

/** First and last calendar date of the month containing the date. */
export function monthRange(iso: string): { from: string; to: string } {
  const { y, m } = parseIsoDate(iso);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, "0");
  return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${String(last).padStart(2, "0")}` };
}

/** Same day-of-month shifted by whole months (clamped to the month's last day), e.g. for month paging. */
export function addMonths(iso: string, months: number): string {
  const { y, m, d } = parseIsoDate(iso);
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, last))).toISOString().slice(0, 10);
}

/** Every calendar date from..to inclusive. */
export function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** The UTC instant of 00:00 Manila time on the given calendar date. */
export function manilaMidnightUtc(iso: string): Date {
  const { y, m, d } = parseIsoDate(iso);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0) - 8 * 60 * 60 * 1000);
}

const clockFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: STORE_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Manila wall-clock time "HH:MM" for an instant. */
export function manilaClock(instant: Date): string {
  return clockFmt.format(instant);
}

/** The instant of "HH:MM" Manila time on a business date (pre-order pick-up times). */
export function manilaInstant(iso: string, hhmm: string): Date {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!m) throw new Error(`Invalid time: ${hhmm}`);
  return new Date(manilaMidnightUtc(iso).getTime() + (Number(m[1]) * 60 + Number(m[2])) * 60_000);
}

/** Zero-padded daily order number for display/receipt: 7 -> "007". */
export function formatDailyNumber(n: number): string {
  if (!Number.isSafeInteger(n) || n <= 0) throw new Error(`Invalid daily number ${n}`);
  return String(n).padStart(3, "0");
}
