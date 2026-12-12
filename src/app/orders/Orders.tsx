"use client";

import { useCallback, useEffect, useState } from "react";
import { HomeButton } from "@/components/HomeButton";
import { PrinterBadge } from "@/components/PrinterBadge";
import { businessDateOf, dayOfWeek, parseIsoDate } from "@/lib/business-date";
import { formatPHP } from "@/lib/money";
import { afterGrabCommission, GRAB_COMMISSION_PCT, CANCELLED_REASON, type DaySummary, type DayTotals, type OrderView } from "@/lib/orders";
import { SERVICE_LABEL } from "@/lib/receipt/model";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const PRINT_LABEL: Record<string, string> = { queued: "waiting to print", claimed: "printing…", done: "printed", failed: "print failed" };

const longDate = (iso: string) => {
  const { y, m, d } = parseIsoDate(iso);
  return `${DAYS[dayOfWeek(iso)]}, ${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`;
};

interface Data {
  from: string;
  to: string;
  orders: OrderView[] | null;
  summary: DaySummary;
  days: DayTotals[];
}

/** Client-only. Today's sales: headline total, Store/Grab split, items sold and the order list (reprint, void). */
export function Orders() {
  const today = businessDateOf(new Date());
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [voiding, setVoiding] = useState<OrderView | null>(null);
  const [voidKind, setVoidKind] = useState<"cancelled" | "mistake" | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // Transactions = today only; past periods are in Back office → Analytics.
  const from = today;
  const to = today;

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

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center gap-3 px-3 py-2">
        <HomeButton />
        <h1 className="text-xl font-bold">Transactions</h1>
        <div className="flex-1" />
        <PrinterBadge />
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-5 p-3 pb-10">
        <div className="flex flex-col items-center py-2">
          <span className="text-2xl font-bold">Today</span>
          <span className="text-muted">{longDate(today)}</span>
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
                          <span className="ml-2 rounded-full bg-store-soft px-2.5 py-0.5 text-sm font-semibold text-store-ink">Store{o.service && ` · ${SERVICE_LABEL[o.service]}`}</span>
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
