"use client";

import { useCallback, useEffect, useState } from "react";
import { HomeButton } from "@/components/HomeButton";
import { PrinterBadge } from "@/components/PrinterBadge";
import { addDays, addMonths, businessDateOf, dayOfWeek, monthRange, parseIsoDate, weekStart } from "@/lib/business-date";
import { formatPHP } from "@/lib/money";
import { afterGrabCommission, GRAB_COMMISSION_PCT, CANCELLED_REASON, type DaySummary, type DayTotals, type OrderView } from "@/lib/orders";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const PRINT_LABEL: Record<string, string> = { queued: "waiting to print", claimed: "printing…", done: "printed", failed: "print failed" };

type Mode = "day" | "week" | "month";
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
  return { title: monthRange(today).from === from ? "This month" : MONTHS[m - 1], sub: `${MONTHS[m - 1]} ${y}` };
}

interface Data {
  from: string;
  to: string;
  orders: OrderView[] | null;
  summary: DaySummary;
  days: DayTotals[];
}

/** Client-only. Sales for a day, week or month: headline total, Store/Grab split, orders (day) or days (week/month). */
export function Orders() {
  const today = businessDateOf(new Date());
  const [period, setPeriod] = useState<Period>({ mode: "day", anchor: today });
  const [picking, setPicking] = useState(false);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [voiding, setVoiding] = useState<OrderView | null>(null);
  const [voidKind, setVoidKind] = useState<"cancelled" | "mistake" | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const { from, to } = rangeOf(period);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/orders?from=${from}&to=${to}`);
      if (res.status === 401) throw new Error("Signed out — unlock the app again.");
      if (!res.ok) throw new Error(`Could not load transactions (${res.status}).`);
      const d: Data = await res.json();
      if (d.from !== from || d.to !== to) return;
      setData(d);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load transactions. Check the internet connection.");
    }
  }, [from, to]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, 15_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  async function post(url: string, body: unknown): Promise<boolean> {
    setBusy(true);
    try {
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d.error ?? `Failed (${res.status})`);
        return false;
      }
      return true;
    } catch {
      setError("No connection — try again.");
      return false;
    } finally {
      setBusy(false);
      void load();
    }
  }

  async function reprint(o: OrderView) {
    if (await post("/api/orders/reprint", { id: o.id })) setNotice(`Reprint of #${o.number} sent to printer`);
  }

  function closeVoid() {
    setVoiding(null);
    setVoidKind(null);
  }

  async function confirmVoid() {
    if (!voiding || !voidKind) return;
    const ok =
      voidKind === "cancelled"
        ? await post("/api/orders/void", { id: voiding.id, reason: CANCELLED_REASON })
        : await post("/api/orders/delete", { id: voiding.id });
    if (ok) {
      setNotice(voidKind === "cancelled" ? `Order #${voiding.number} marked cancelled` : `Order #${voiding.number} removed`);
      setOpen(null);
      closeVoid();
    }
  }

  const current = data && data.from === from && data.to === to ? data : null;
  const s = current?.summary;
  const grabNet = s ? afterGrabCommission(s.grab.salesCents) : 0;
  const total = s ? s.store.salesCents + grabNet : 0;
  const head = periodTitle(period, today);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center gap-3 px-3 py-2">
        <HomeButton />
        <h1 className="text-xl font-bold">Transactions</h1>
        <div className="flex-1" />
        <PrinterBadge />
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-5 p-3 pb-10">
        {/* Period: tap to change day / week / month */}
        <div className="flex justify-center">
          <button onClick={() => setPicking(true)} className="press flex flex-col items-center rounded-4xl px-8 py-2 active:bg-sunken">
            <span className="flex items-center gap-2 text-2xl font-bold">
              {head.title}
              <svg viewBox="0 0 20 20" className="h-5 w-5 text-muted" fill="currentColor" aria-hidden>
                <path d="M5.5 7.5 10 12l4.5-4.5" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="text-muted">{head.sub}</span>
          </button>
        </div>

        {error && <p className="rounded-2xl bg-danger-soft p-4 text-danger">{error}</p>}
        {notice && (
          <p className="rounded-2xl bg-ok-soft p-4 font-semibold text-grab-ink" onClick={() => setNotice(null)}>
            {notice}
          </p>
        )}

        {/* Headline */}
        <section className="py-2 text-center">
          <div className="text-sm font-semibold uppercase tracking-widest text-muted">Total sales</div>
          <div className="text-6xl font-bold tracking-tight text-store-ink sm:text-7xl">{s ? formatPHP(total) : "—"}</div>
          {s && (
            <div className="mt-1 text-muted">
              {s.orders} {s.orders === 1 ? "order" : "orders"}
              {s.orders > 0 && ` · avg ${formatPHP(s.averageCents)}`}
            </div>
          )}
        </section>

        {s && (
          <section className="grid grid-cols-2 gap-3">
            <div className="rounded-4xl bg-store-soft p-5 text-store-ink">
              <div className="text-sm font-semibold">Store</div>
              <div className="text-3xl font-bold">{formatPHP(s.store.salesCents)}</div>
              <div className="text-sm opacity-75">{s.store.orders} orders</div>
            </div>
            <div className="rounded-4xl bg-grab-soft p-5 text-grab-ink">
              <div className="text-sm font-semibold">Grab*</div>
              <div className="text-3xl font-bold">{formatPHP(grabNet)}</div>
              <div className="text-sm opacity-75">
                {s.grab.orders} orders · {formatPHP(s.grab.salesCents)} at menu price
              </div>
            </div>
            <p className="col-span-2 px-2 text-xs text-muted">
              * Grab is shown after taking off Grab&apos;s {GRAB_COMMISSION_PCT}% commission, so it is roughly what reaches the business; the total
              above uses this figure. This is for this quick view only — saved orders and sales records keep the full menu prices.
            </p>
          </section>
        )}

        {s && s.items.length > 0 && (
          <details className="rounded-4xl bg-card p-5">
            <summary className="cursor-pointer font-semibold">Items sold ({s.items.reduce((n, i) => n + i.qty, 0)})</summary>
            <table className="mt-2 w-full text-sm">
              <tbody className="divide-y divide-line">
                {s.items.map((i) => (
                  <tr key={i.name}>
                    <td className="py-1.5">{i.name}</td>
                    <td className="py-1.5 text-right font-semibold">{i.qty}</td>
                    <td className="py-1.5 text-right text-muted">{formatPHP(i.salesCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}

        {/* Week / month: one row per day, tap to open that day */}
        {current && !current.orders && <DayBars days={current.days} today={today} onPick={(d) => setPeriod({ mode: "day", anchor: d })} />}

        {/* Day: the order list */}
        {current?.orders && (
          <section className="rounded-4xl bg-card">
            {current.orders.length === 0 && <p className="p-5 text-muted">No orders on this day.</p>}
            <ul className="divide-y divide-line">
              {current.orders.map((o) => (
                <li key={o.id} className={`p-4 ${o.status === "voided" ? "opacity-50" : ""}`}>
                  <button className="flex w-full items-center gap-3 text-left" onClick={() => setOpen(open === o.id ? null : o.id)}>
                    <span className={`w-12 shrink-0 text-base font-semibold text-muted ${o.status === "voided" ? "line-through" : ""}`}>#{o.number}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block">
                        {o.time}
                        {o.channel === "grab" ? (
                          <span className="ml-2 rounded-full bg-grab-soft px-2.5 py-0.5 text-sm font-bold text-grab-ink">Grab {o.grabRef}</span>
                        ) : (
                          <span className="ml-2 rounded-full bg-store-soft px-2.5 py-0.5 text-sm font-semibold text-store-ink">Store</span>
                        )}
                        {o.pickupTime && <span className="ml-2 text-sm">pick-up {o.pickupTime}</span>}
                      </span>
                      <span className="block truncate text-sm text-muted">{o.lines.map((l) => `${l.qty}× ${l.name}`).join(", ")}</span>
                    </span>
                    <span className="text-right">
                      <span className={`block text-lg font-bold ${o.status === "voided" ? "line-through" : ""}`}>{formatPHP(o.subtotalCents)}</span>
                      <span className={`block text-xs ${o.print?.status === "failed" ? "font-bold text-danger" : "text-muted"}`}>
                        {o.status === "voided" ? "cancelled" : o.print ? PRINT_LABEL[o.print.status] : "no receipt"}
                      </span>
                    </span>
                  </button>
                  {open === o.id && (
                    <div className="mt-3 space-y-3 rounded-3xl bg-sunken p-4 text-ink">
                      <table className="w-full text-sm">
                        <tbody>
                          {o.lines.map((l) => (
                            <tr key={l.lineNo}>
                              <td className="py-0.5">
                                {l.qty} × {l.name}
                              </td>
                              <td className="py-0.5 text-right">{formatPHP(l.lineTotalCents)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {o.status === "voided" && <p className="text-sm text-danger">Cancelled — not counted in sales ({o.voidReason})</p>}
                      {o.print?.status === "failed" && o.print.error && <p className="text-sm text-danger">Printer: {o.print.error}</p>}
                      {o.expectedSettlementDate && <p className="text-sm text-muted">Grab pays out by {o.expectedSettlementDate}</p>}
                      <div className="flex gap-2">
                        <button disabled={busy} onClick={() => reprint(o)} className="press h-12 flex-1 rounded-full bg-store font-semibold text-white disabled:opacity-40">
                          Reprint receipt
                        </button>
                        {o.status === "placed" && (
                          <button disabled={busy} onClick={() => setVoiding(o)} className="press h-12 flex-1 rounded-full bg-card font-semibold text-danger disabled:opacity-40">
                            Void…
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
        {!current && !error && <p className="text-center text-muted">Loading…</p>}
      </main>

      {picking && (
        <PeriodSheet
          period={period}
          today={today}
          onClose={() => setPicking(false)}
          onPick={(p) => {
            setPeriod(p);
            setOpen(null);
            setPicking(false);
          }}
        />
      )}

      {voiding && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/30 sm:items-center" onClick={closeVoid}>
          <div className="w-full max-w-md space-y-3 rounded-t-4xl bg-card p-5 sm:rounded-4xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-xl font-bold">
              Void order #{voiding.number} ({formatPHP(voiding.subtotalCents)})
            </h3>
            <button
              onClick={() => setVoidKind("cancelled")}
              className={`press block w-full rounded-3xl p-4 text-left ${voidKind === "cancelled" ? "bg-danger-soft ring-2 ring-danger" : "bg-sunken"}`}
            >
              <span className="block font-bold">Customer cancelled</span>
              <span className="text-sm text-muted">Stays in the list, struck out. Not counted in sales.</span>
            </button>
            <button
              onClick={() => setVoidKind("mistake")}
              className={`press block w-full rounded-3xl p-4 text-left ${voidKind === "mistake" ? "bg-danger-soft ring-2 ring-danger" : "bg-sunken"}`}
            >
              <span className="block font-bold">Entered by mistake</span>
              <span className="text-sm text-muted">Duplicate, wrong or test order. Deleted completely — this cannot be undone.</span>
            </button>
            <div className="flex gap-2 pt-1">
              <button onClick={closeVoid} className="press h-14 flex-1 rounded-full bg-sunken font-semibold">
                Keep order
              </button>
              <button disabled={!voidKind || busy} onClick={confirmVoid} className="press h-14 flex-1 rounded-full bg-danger font-bold text-white disabled:opacity-40">
                {voidKind === "mistake" ? "Delete order" : "Void order"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Week / month view: a row per day with a Store + Grab (after commission) bar. Rows double as the data table. */
function DayBars({ days, today, onPick }: { days: DayTotals[]; today: string; onPick: (date: string) => void }) {
  const rows = days.map((d) => ({ ...d, grabNet: afterGrabCommission(d.grabCents), total: d.storeCents + afterGrabCommission(d.grabCents) }));
  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <section className="rounded-4xl bg-card p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">By day</h2>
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
        {rows.map((r) => {
          const future = r.date > today;
          const closed = dayOfWeek(r.date) === 0;
          return (
            <li key={r.date}>
              <button
                disabled={future}
                onClick={() => onPick(r.date)}
                title={`${DAYS[dayOfWeek(r.date)]} ${r.date}: Store ${formatPHP(r.storeCents)}, Grab* ${formatPHP(r.grabNet)}, ${r.orders} orders`}
                className="press flex w-full items-center gap-3 rounded-2xl px-2 py-1.5 text-left active:bg-sunken disabled:opacity-40"
              >
                <span className={`w-20 shrink-0 text-sm ${closed ? "text-slate-400" : ""}`}>
                  <span className="font-semibold">{DAYS[dayOfWeek(r.date)].slice(0, 3)}</span> {parseIsoDate(r.date).d}
                </span>
                <span className="flex h-5 min-w-0 flex-1 gap-0.5">
                  {r.storeCents > 0 && <span className="h-full rounded-r-[4px] rounded-l-sm bg-chart-store" style={{ width: `${(r.storeCents / max) * 100}%` }} />}
                  {r.grabNet > 0 && <span className="h-full rounded-r-[4px] bg-chart-grab" style={{ width: `${(r.grabNet / max) * 100}%` }} />}
                </span>
                <span className="w-24 shrink-0 text-right text-sm font-semibold">{r.total ? formatPHP(r.total) : <span className="text-slate-400">—</span>}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Choose a day, a week (Mon–Sun) or a month. */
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
          {(["day", "week", "month"] as const).map((md) => (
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
        </div>

        {mode !== "month" ? (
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
