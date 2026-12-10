"use client";

import { useCallback, useEffect, useState } from "react";
import { byDay, byHour, byMonth, type Bucket, type SalesRow } from "@/lib/analytics";
import { addDays, addMonths, businessDateOf, dayOfWeek, monthRange, parseIsoDate, weekStart } from "@/lib/business-date";
import { formatPHP } from "@/lib/money";
import { afterGrabCommission, GRAB_COMMISSION_PCT } from "@/lib/orders";
import { AdminHeader } from "../ui";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** First year with app sales (Tentpole went live Dec 2026). */
const FIRST_YEAR = 2026;

type Mode = "day" | "week" | "month" | "year";
interface Period {
  mode: Mode;
  /** Any date inside the period. */
  anchor: string;
}

function rangeOf(p: Period): { from: string; to: string } {
  if (p.mode === "day") return { from: p.anchor, to: p.anchor };
  if (p.mode === "week") {
    const from = weekStart(p.anchor);
    return { from, to: addDays(from, 6) };
  }
  if (p.mode === "year") {
    const y = parseIsoDate(p.anchor).y;
    return { from: `${y}-01-01`, to: `${y}-12-31` };
  }
  return monthRange(p.anchor);
}

const shortDate = (iso: string) => {
  const { m, d } = parseIsoDate(iso);
  return `${d} ${MONTHS[m - 1].slice(0, 3)}`;
};
const longDate = (iso: string) => `${shortDate(iso)} ${parseIsoDate(iso).y}`;

function periodTitle(p: Period, today: string): { title: string; sub: string } {
  const { from, to } = rangeOf(p);
  if (p.mode === "day") {
    const dow = DAYS[dayOfWeek(p.anchor)];
    return { title: p.anchor === today ? "Today" : p.anchor === addDays(today, -1) ? "Yesterday" : dow, sub: `${dow}, ${longDate(p.anchor)}${dayOfWeek(p.anchor) === 0 ? " · normally closed" : ""}` };
  }
  if (p.mode === "week") {
    const thisWeek = weekStart(today) === from;
    return { title: thisWeek ? "This week" : `Week of ${shortDate(from)}`, sub: `${shortDate(from)} – ${longDate(to)}` };
  }
  const { y, m } = parseIsoDate(from);
  if (p.mode === "year") return { title: y === parseIsoDate(today).y ? "This year" : String(y), sub: `January – December ${y}` };
  return { title: monthRange(today).from === from ? "This month" : MONTHS[m - 1], sub: `${MONTHS[m - 1]} ${y}` };
}

interface Data {
  from: string;
  to: string;
  rows: SalesRow[];
  items: { name: string; qty: number; salesCents: number }[];
}

/** Back office: sales for any day, week, month or year, with simple charts. */
export function Analytics() {
  const today = businessDateOf(new Date());
  const [period, setPeriod] = useState<Period>({ mode: "week", anchor: today });
  const [picking, setPicking] = useState(false);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { from, to } = rangeOf(period);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/analytics?from=${from}&to=${to}`);
      if (res.status === 401 || res.status === 403) throw new Error("The admin passcode is needed — go Home, Lock, and unlock with the admin passcode.");
      if (!res.ok) throw new Error(`Could not load (${res.status}).`);
      const d: Data = await res.json();
      if (d.from !== from || d.to !== to) return;
      setData(d);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load. Check the internet connection.");
    }
  }, [from, to]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const current = data && data.from === from && data.to === to ? data : null;
  const rows = current?.rows ?? [];
  const store = rows.filter((r) => r.channel === "store").reduce((n, r) => n + r.salesCents, 0);
  const grab = rows.filter((r) => r.channel === "grab").reduce((n, r) => n + r.salesCents, 0);
  const orders = rows.reduce((n, r) => n + r.orders, 0);
  const storeOrders = rows.filter((r) => r.channel === "store").reduce((n, r) => n + r.orders, 0);
  const grabNet = afterGrabCommission(grab);
  const total = store + grabNet;
  const head = periodTitle(period, today);

  let chartTitle = "";
  let buckets: { bucket: Bucket; label: string; onPick?: () => void; dim?: boolean }[] = [];
  if (current) {
    if (period.mode === "day") {
      chartTitle = "By hour";
      buckets = byHour(rows).map((b) => ({ bucket: b, label: `${b.key}:00` }));
    } else if (period.mode === "year") {
      chartTitle = "By month";
      buckets = byMonth(rows, from, to).map((b) => ({
        bucket: b,
        label: MONTHS[Number(b.key.slice(5)) - 1].slice(0, 3),
        onPick: `${b.key}-01` <= today ? () => setPeriod({ mode: "month", anchor: `${b.key}-01` }) : undefined,
      }));
    } else {
      chartTitle = "By day";
      buckets = byDay(rows, from, to).map((b) => ({
        bucket: b,
        label: `${DAYS[dayOfWeek(b.key)].slice(0, 3)} ${parseIsoDate(b.key).d}`,
        onPick: b.key <= today ? () => setPeriod({ mode: "day", anchor: b.key }) : undefined,
        dim: dayOfWeek(b.key) === 0,
      }));
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <AdminHeader title="Analytics" />
      <main className="mx-auto w-full max-w-4xl flex-1 space-y-5 p-3 pt-0 pb-10">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <div className="flex rounded-full bg-sunken p-1" role="radiogroup" aria-label="Period">
            {(["day", "week", "month", "year"] as const).map((md) => (
              <button
                key={md}
                role="radio"
                aria-checked={period.mode === md}
                onClick={() => setPeriod({ mode: md, anchor: period.anchor > today ? today : period.anchor })}
                className={`h-11 rounded-full px-5 font-semibold capitalize ${period.mode === md ? "bg-store text-white" : "text-slate-700"}`}
              >
                {md}
              </button>
            ))}
          </div>
        </div>
        <div className="flex justify-center">
          <button onClick={() => setPicking(true)} className="press flex flex-col items-center rounded-4xl px-8 py-2 active:bg-sunken">
            <span className="flex items-center gap-2 text-2xl font-bold">
              {head.title}
              <svg viewBox="0 0 20 20" className="h-5 w-5 text-muted" aria-hidden>
                <path d="M5.5 7.5 10 12l4.5-4.5" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="text-muted">{head.sub}</span>
          </button>
        </div>

        {error && <p className="rounded-2xl bg-danger-soft p-4 text-danger">{error}</p>}

        <section className="py-2 text-center">
          <div className="text-sm font-semibold uppercase tracking-widest text-muted">Total sales</div>
          <div className="text-6xl font-bold tracking-tight text-store-ink sm:text-7xl">{current ? formatPHP(total) : "—"}</div>
          {current && (
            <div className="mt-1 text-muted">
              {orders} {orders === 1 ? "order" : "orders"}
              {orders > 0 && ` · avg ${formatPHP(Math.round((store + grab) / orders))} at menu price`}
            </div>
          )}
        </section>

        {current && (
          <section className="grid grid-cols-2 gap-3">
            <div className="rounded-4xl bg-store-soft p-5 text-store-ink">
              <div className="text-sm font-semibold">Store</div>
              <div className="text-3xl font-bold">{formatPHP(store)}</div>
              <div className="text-sm opacity-75">{storeOrders} orders</div>
            </div>
            <div className="rounded-4xl bg-grab-soft p-5 text-grab-ink">
              <div className="text-sm font-semibold">Grab*</div>
              <div className="text-3xl font-bold">{formatPHP(grabNet)}</div>
              <div className="text-sm opacity-75">
                {orders - storeOrders} orders · {formatPHP(grab)} at menu price
              </div>
            </div>
            <p className="col-span-2 px-2 text-xs text-muted">
              * Grab is shown after taking off Grab&apos;s {GRAB_COMMISSION_PCT}% commission (roughly what reaches the business); the totals use
              this figure. Saved orders keep their full menu prices. Cancelled orders are not counted.
            </p>
          </section>
        )}

        {current && buckets.length > 0 && <BarRows title={chartTitle} rows={buckets} />}
        {current && current.items.length > 0 && <BestSellers items={current.items} />}
        {current && orders === 0 && <p className="text-center text-muted">No sales in this period.</p>}
      </main>

      {picking && (
        <PeriodSheet
          period={period}
          today={today}
          onClose={() => setPicking(false)}
          onPick={(p) => {
            setPeriod(p);
            setPicking(false);
          }}
        />
      )}
    </div>
  );
}

/**
 * Horizontal stacked bars, one row per hour / day / month: Store then Grab (after commission), same scale.
 * Rows double as the data table (label, bars, total). Tap a day or month to open it.
 */
function BarRows({ title, rows }: { title: string; rows: { bucket: Bucket; label: string; onPick?: () => void; dim?: boolean }[] }) {
  const vals = rows.map((r) => ({ ...r, grabNet: afterGrabCommission(r.bucket.grabCents), store: r.bucket.storeCents }));
  const max = Math.max(1, ...vals.map((v) => v.store + v.grabNet));
  return (
    <section className="rounded-4xl bg-card p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        <div className="flex gap-4 text-sm text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-chart-store" /> Store
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-chart-grab" /> Grab*
          </span>
        </div>
      </div>
      <ul className="space-y-1">
        {vals.map((v) => {
          const total = v.store + v.grabNet;
          const inner = (
            <>
              <span className={`w-16 shrink-0 text-sm font-semibold ${v.dim ? "text-slate-400" : ""}`}>{v.label}</span>
              <span className="flex h-6 min-w-0 flex-1 gap-0.5">
                {v.store > 0 && <span className="h-full rounded-l-sm rounded-r-[4px] bg-chart-store" style={{ width: `${(v.store / max) * 100}%` }} />}
                {v.grabNet > 0 && <span className="h-full rounded-r-[4px] bg-chart-grab" style={{ width: `${(v.grabNet / max) * 100}%` }} />}
              </span>
              <span className="w-28 shrink-0 text-right text-sm">
                <span className="font-semibold">{total ? formatPHP(total) : <span className="text-slate-400">—</span>}</span>
                {v.bucket.orders > 0 && <span className="block text-xs text-muted">{v.bucket.orders} orders</span>}
              </span>
            </>
          );
          const tip = `${v.label}: Store ${formatPHP(v.store)}, Grab* ${formatPHP(v.grabNet)}, ${v.bucket.orders} orders`;
          return (
            <li key={v.bucket.key}>
              {v.onPick ? (
                <button onClick={v.onPick} title={tip} className="press flex w-full items-center gap-3 rounded-2xl px-2 py-1 text-left active:bg-sunken">
                  {inner}
                </button>
              ) : (
                <div title={tip} className="flex items-center gap-3 px-2 py-1">
                  {inner}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Top items by quantity sold (one series, so one colour; the number is printed on each row). */
function BestSellers({ items }: { items: Data["items"] }) {
  const max = Math.max(1, ...items.map((i) => i.qty));
  return (
    <section className="rounded-4xl bg-card p-5">
      <h2 className="mb-3 font-semibold">Best sellers</h2>
      <ol className="space-y-1.5">
        {items.map((i, n) => (
          <li key={i.name} className="flex items-center gap-3" title={`${i.name}: ${i.qty} sold, ${formatPHP(i.salesCents)}`}>
            <span className="w-5 shrink-0 text-right text-sm text-muted">{n + 1}</span>
            <span className="w-44 shrink-0 truncate text-sm font-semibold">{i.name}</span>
            <span className="h-4 min-w-0 flex-1">
              <span className="block h-full rounded-r-[4px] rounded-l-sm bg-chart-store" style={{ width: `${(i.qty / max) * 100}%` }} />
            </span>
            <span className="w-10 shrink-0 text-right text-sm font-bold">{i.qty}</span>
            <span className="w-24 shrink-0 text-right text-sm text-muted">{formatPHP(i.salesCents)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Choose a day, a week (Mon–Sun), a month or a year. */
function PeriodSheet({ period, today, onClose, onPick }: { period: Period; today: string; onClose: () => void; onPick: (p: Period) => void }) {
  const [mode, setMode] = useState<Mode>(period.mode);
  const [view, setView] = useState(monthRange(period.anchor).from); // first day of the month shown
  const { from: selFrom, to: selTo } = rangeOf(period);
  const { y, m } = parseIsoDate(view);
  const thisMonth = monthRange(today).from;

  // Calendar grid: Monday-first weeks covering the shown month.
  const gridStart = weekStart(view);
  const { to: monthEnd } = monthRange(view);
  const weeks: string[][] = [];
  for (let d = gridStart; d <= monthEnd; d = addDays(d, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)));

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/30 sm:items-center" onClick={onClose}>
      <div className="w-full max-w-md rounded-t-4xl bg-card p-5 sm:rounded-4xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex rounded-full bg-sunken p-1" role="radiogroup" aria-label="Show">
          {(["day", "week", "month", "year"] as const).map((md) => (
            <button
              key={md}
              role="radio"
              aria-checked={mode === md}
              onClick={() => setMode(md)}
              className={`h-11 flex-1 rounded-full font-semibold capitalize transition-colors ${mode === md ? "bg-store text-white" : "text-slate-700"}`}
            >
              {md}
            </button>
          ))}
        </div>

        <div className="mb-3 flex flex-wrap gap-2">
          {mode === "day" && <Chip onClick={() => onPick({ mode: "day", anchor: today })}>Today</Chip>}
          {mode === "day" && <Chip onClick={() => onPick({ mode: "day", anchor: addDays(today, -1) })}>Yesterday</Chip>}
          {mode === "week" && <Chip onClick={() => onPick({ mode: "week", anchor: today })}>This week</Chip>}
          {mode === "week" && <Chip onClick={() => onPick({ mode: "week", anchor: addDays(today, -7) })}>Last week</Chip>}
          {mode === "month" && <Chip onClick={() => onPick({ mode: "month", anchor: today })}>This month</Chip>}
          {mode === "month" && <Chip onClick={() => onPick({ mode: "month", anchor: addMonths(thisMonth, -1) })}>Last month</Chip>}
          {mode === "year" && <Chip onClick={() => onPick({ mode: "year", anchor: today })}>This year</Chip>}
        </div>

        {mode === "year" ? (
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: parseIsoDate(today).y - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i).map((yr) => (
              <button
                key={yr}
                onClick={() => onPick({ mode: "year", anchor: `${yr}-01-01` })}
                className={`press h-12 rounded-full font-semibold ${period.mode === "year" && selFrom === `${yr}-01-01` ? "bg-store text-white" : "bg-sunken"}`}
              >
                {yr}
              </button>
            ))}
          </div>
        ) : mode !== "month" ? (
          <>
            <div className="mb-2 flex items-center justify-between">
              <NavButton label="Previous month" onClick={() => setView(addMonths(view, -1))} dir="left" />
              <span className="text-lg font-bold">
                {MONTHS[m - 1]} {y}
              </span>
              <NavButton label="Next month" onClick={() => setView(addMonths(view, 1))} dir="right" disabled={view >= thisMonth} />
            </div>
            <div className="grid grid-cols-7 text-center text-xs font-semibold text-muted">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>
            <div className="space-y-1">
              {weeks.map((wk) => {
                const weekSelected = period.mode === "week" && mode === "week" && wk[0] === selFrom;
                return (
                  <div key={wk[0]} className={`grid grid-cols-7 rounded-full ${weekSelected ? "bg-store-soft" : mode === "week" ? "hover:bg-sunken" : ""}`}>
                    {wk.map((d) => {
                      const inMonth = d.slice(0, 7) === view.slice(0, 7);
                      const future = d > today;
                      const daySelected = mode === "day" && period.mode === "day" && d === selFrom && d === selTo;
                      return (
                        <button
                          key={d}
                          disabled={future || (mode === "week" && wk[0] > today)}
                          onClick={() => onPick({ mode, anchor: d })}
                          className={`press mx-auto flex h-11 w-11 items-center justify-center rounded-full disabled:opacity-30 ${
                            daySelected ? "bg-store font-bold text-white" : d === today ? "font-bold text-store-ink ring-2 ring-store-soft" : ""
                          } ${inMonth ? "" : "text-slate-400"}`}
                        >
                          {parseIsoDate(d).d}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <div className="mb-2 flex items-center justify-between">
              <NavButton label="Previous year" onClick={() => setView(addMonths(view, -12))} dir="left" />
              <span className="text-lg font-bold">{y}</span>
              <NavButton label="Next year" onClick={() => setView(addMonths(view, 12))} dir="right" disabled={y >= parseIsoDate(today).y} />
            </div>
            <div className="grid grid-cols-3 gap-2">
              {MONTHS.map((name, i) => {
                const first = `${y}-${String(i + 1).padStart(2, "0")}-01`;
                const selected = period.mode === "month" && selFrom === first;
                return (
                  <button
                    key={name}
                    disabled={first > today}
                    onClick={() => onPick({ mode: "month", anchor: first })}
                    className={`press h-12 rounded-full font-semibold disabled:opacity-30 ${selected ? "bg-store text-white" : "bg-sunken"}`}
                  >
                    {name.slice(0, 3)}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Chip({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="press h-10 rounded-full bg-store-soft px-4 font-semibold text-store-ink">
      {children}
    </button>
  );
}

function NavButton({ label, onClick, dir, disabled }: { label: string; onClick: () => void; dir: "left" | "right"; disabled?: boolean }) {
  return (
    <button aria-label={label} onClick={onClick} disabled={disabled} className="press flex h-11 w-11 items-center justify-center rounded-full bg-sunken disabled:opacity-30">
      <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden>
        <path d={dir === "left" ? "M12 5 7 10l5 5" : "M8 5l5 5-5 5"} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
