import { datesBetween } from "./business-date";
import type { Cents } from "./money";

/** One bucket on an Analytics chart (an hour, a day or a month). Store and Grab at menu price. */
export interface Bucket {
  key: string;
  orders: number;
  storeCents: Cents;
  grabCents: Cents;
}

export interface SalesRow {
  /** business date 'YYYY-MM-DD' */
  date: string;
  /** Manila hour 0–23 */
  hour: number;
  channel: "store" | "grab";
  orders: number;
  salesCents: Cents;
}

export const MAX_ANALYTICS_DAYS = 366;

const empty = (key: string): Bucket => ({ key, orders: 0, storeCents: 0, grabCents: 0 });

function add(b: Bucket, r: SalesRow) {
  b.orders += r.orders;
  if (r.channel === "grab") b.grabCents += r.salesCents;
  else b.storeCents += r.salesCents;
}

/** Every date from..to (empty days included). */
export function byDay(rows: readonly SalesRow[], from: string, to: string): Bucket[] {
  const m = new Map(datesBetween(from, to).map((d) => [d, empty(d)]));
  for (const r of rows) {
    const b = m.get(r.date);
    if (b) add(b, r);
  }
  return [...m.values()];
}

/** Every month 'YYYY-MM' touched by from..to (empty months included). */
export function byMonth(rows: readonly SalesRow[], from: string, to: string): Bucket[] {
  const m = new Map<string, Bucket>();
  for (const d of datesBetween(from, to)) if (!m.has(d.slice(0, 7))) m.set(d.slice(0, 7), empty(d.slice(0, 7)));
  for (const r of rows) {
    const b = m.get(r.date.slice(0, 7));
    if (b) add(b, r);
  }
  return [...m.values()];
}

/** Opening hours 12–17 always shown; other hours only when they had sales. Key = 'HH'. */
export function byHour(rows: readonly SalesRow[]): Bucket[] {
  const m = new Map<number, Bucket>();
  for (let h = 12; h < 18; h++) m.set(h, empty(String(h).padStart(2, "0")));
  for (const r of rows) {
    if (!m.has(r.hour)) m.set(r.hour, empty(String(r.hour).padStart(2, "0")));
    add(m.get(r.hour)!, r);
  }
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([, b]) => b);
}
