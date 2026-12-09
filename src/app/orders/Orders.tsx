"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PrinterBadge } from "@/components/PrinterBadge";
import { addDays, businessDateOf, dayOfWeek } from "@/lib/business-date";
import { formatPHP } from "@/lib/money";
import { VOID_REASONS, type DaySummary, type OrderView } from "@/lib/orders";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const PRINT_LABEL: Record<string, string> = { queued: "waiting to print", claimed: "printing…", done: "printed", failed: "print failed" };

/** Client-only. Today's orders: reprint, void with reason, end-of-day summary. */
export function Orders() {
  const today = businessDateOf(new Date());
  const [date, setDate] = useState(today);
  const [orders, setOrders] = useState<OrderView[] | null>(null);
  const [summary, setSummary] = useState<DaySummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [voiding, setVoiding] = useState<OrderView | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/orders?date=${date}`);
      if (res.status === 401) throw new Error("Signed out — unlock the app again.");
      if (!res.ok) throw new Error(`Could not load orders (${res.status}).`);
      const data = await res.json();
      if (data.businessDate !== date) return;
      setOrders(data.orders);
      setSummary(data.summary);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load orders. Check the internet connection.");
    }
  }, [date]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, 10_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  async function post(url: string, body: unknown): Promise<boolean> {
    setBusy(true);
    try {
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? `Failed (${res.status})`);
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

  async function confirmVoid() {
    if (!voiding || !reason.trim()) return;
    if (await post("/api/orders/void", { id: voiding.id, reason })) {
      setNotice(`Order #${voiding.number} voided`);
      setVoiding(null);
      setReason("");
    }
  }

  const dow = dayOfWeek(date);
  const s = summary;
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center gap-2 bg-blue-900 px-3 py-2 text-white">
        <Link href="/pos" className="rounded-lg bg-white/15 px-3 py-3 font-semibold">
          ← POS
        </Link>
        <h1 className="ml-1 text-xl font-bold">Orders</h1>
        <div className="flex-1" />
        <PrinterBadge />
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-4 p-3">
        <div className="flex items-center justify-between gap-2">
          <button onClick={() => setDate(addDays(date, -1))} className="h-12 rounded-xl bg-white px-4 font-semibold shadow">
            ← Prev
          </button>
          <div className="text-center">
            <div className="text-lg font-bold">{date === today ? "Today" : DAYS[dow]}</div>
            <div className="text-sm text-slate-500">
              {DAYS[dow]} {date}
              {dow === 0 && " · normally closed"}
            </div>
          </div>
          <button onClick={() => setDate(addDays(date, 1))} disabled={date >= today} className="h-12 rounded-xl bg-white px-4 font-semibold shadow disabled:opacity-30">
            Next →
          </button>
        </div>

        {error && <p className="rounded-lg bg-red-50 p-3 text-red-700">{error}</p>}
        {notice && (
          <p className="rounded-lg bg-green-50 p-3 font-semibold text-green-800" onClick={() => setNotice(null)}>
            {notice}
          </p>
        )}

        {/* End-of-day summary */}
        {s && (
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Total sales" value={formatPHP(s.salesCents)} sub={`${s.orders} orders · avg ${formatPHP(s.averageCents)}`} />
            <Stat label="Store" value={formatPHP(s.store.salesCents)} sub={`${s.store.orders} orders`} />
            <Stat label="Grab (menu price)" value={formatPHP(s.grab.salesCents)} sub={`${s.grab.orders} orders · net ≈ ${formatPHP(s.grab.netCents)}`} />
            <Stat label="Voided" value={String(s.voided)} sub="not counted in totals" />
          </section>
        )}
        {s && s.items.length > 0 && (
          <details className="rounded-2xl bg-white p-4 shadow">
            <summary className="cursor-pointer font-semibold">Items sold ({s.items.reduce((n, i) => n + i.qty, 0)})</summary>
            <table className="mt-2 w-full text-sm">
              <tbody>
                {s.items.map((i) => (
                  <tr key={i.name} className="border-t">
                    <td className="py-1">{i.name}</td>
                    <td className="py-1 text-right font-semibold">{i.qty}</td>
                    <td className="py-1 text-right text-slate-500">{formatPHP(i.salesCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}

        {/* Order list */}
        <section className="rounded-2xl bg-white shadow">
          {orders === null && !error && <p className="p-4 text-slate-500">Loading…</p>}
          {orders?.length === 0 && <p className="p-4 text-slate-500">No orders on this day.</p>}
          <ul className="divide-y">
            {orders?.map((o) => (
              <li key={o.id} className={`p-3 ${o.status === "voided" ? "bg-slate-50 text-slate-400" : ""}`}>
                <button className="flex w-full items-center gap-3 text-left" onClick={() => setOpen(open === o.id ? null : o.id)}>
                  <span className={`text-2xl font-bold ${o.status === "voided" ? "line-through" : ""}`}>#{o.number}</span>
                  <span className="flex-1">
                    <span className="block">
                      {o.time}
                      {o.channel === "grab" ? (
                        <span className="ml-2 rounded bg-green-700 px-2 py-0.5 text-sm font-bold text-white">GRAB {o.grabRef}</span>
                      ) : (
                        <span className="ml-2 rounded bg-blue-100 px-2 py-0.5 text-sm font-semibold text-blue-900">Store</span>
                      )}
                      {o.pickupTime && <span className="ml-2 text-sm">pick-up {o.pickupTime}</span>}
                    </span>
                    <span className="block truncate text-sm text-slate-500">{o.lines.map((l) => `${l.qty}× ${l.name}`).join(", ")}</span>
                  </span>
                  <span className="text-right">
                    <span className={`block text-lg font-bold ${o.status === "voided" ? "line-through" : ""}`}>{formatPHP(o.subtotalCents)}</span>
                    <span className={`block text-xs ${o.print?.status === "failed" ? "font-bold text-red-700" : "text-slate-500"}`}>
                      {o.status === "voided" ? "VOIDED" : o.print ? PRINT_LABEL[o.print.status] : ""}
                    </span>
                  </span>
                </button>
                {open === o.id && (
                  <div className="mt-3 space-y-3 rounded-xl bg-slate-50 p-3 text-slate-900">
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
                    {o.status === "voided" && <p className="text-sm text-red-700">Voided: {o.voidReason}</p>}
                    {o.print?.status === "failed" && o.print.error && <p className="text-sm text-red-700">Printer: {o.print.error}</p>}
                    {o.expectedSettlementDate && <p className="text-sm text-slate-500">Grab pays out by {o.expectedSettlementDate}</p>}
                    <div className="flex gap-2">
                      <button disabled={busy} onClick={() => reprint(o)} className="h-12 flex-1 rounded-xl bg-blue-900 font-semibold text-white disabled:opacity-40">
                        Reprint receipt
                      </button>
                      {o.status === "placed" && (
                        <button disabled={busy} onClick={() => setVoiding(o)} className="h-12 flex-1 rounded-xl border-2 border-red-700 font-semibold text-red-700 disabled:opacity-40">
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
      </main>

      {voiding && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setVoiding(null)}>
          <div className="w-full max-w-md space-y-3 rounded-t-3xl bg-white p-4 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-xl font-bold">
              Void order #{voiding.number} ({formatPHP(voiding.subtotalCents)})?
            </h3>
            <p className="text-sm text-slate-500">The order is kept for the record but removed from all totals. Choose or type a reason:</p>
            <div className="grid grid-cols-2 gap-2">
              {VOID_REASONS.map((r) => (
                <button key={r} onClick={() => setReason(r)} className={`min-h-12 rounded-xl border-2 p-2 text-sm font-semibold ${reason === r ? "border-red-700 bg-red-50" : "border-slate-200"}`}>
                  {r}
                </button>
              ))}
            </div>
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="Reason" className="h-12 w-full rounded-xl border px-3" />
            <div className="flex gap-2">
              <button onClick={() => setVoiding(null)} className="h-14 flex-1 rounded-xl bg-slate-100 font-semibold">
                Cancel
              </button>
              <button disabled={!reason.trim() || busy} onClick={confirmVoid} className="h-14 flex-1 rounded-xl bg-red-700 font-bold text-white disabled:opacity-40">
                Void order
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow">
      <div className="text-sm text-slate-500">{label}</div>
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs text-slate-500">{sub}</div>
    </div>
  );
}
