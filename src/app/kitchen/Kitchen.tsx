"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { HomeButton } from "@/components/HomeButton";
import { KeepAwake } from "@/components/KeepAwake";
import { PrinterBadge } from "@/components/PrinterBadge";
import type { KitchenBoard, KitchenTotal } from "@/lib/kitchen";

const POLL_MS = 2500;

/**
 * Cook's screen (DECISIONS §3): what is left to make across today's open orders — components (Patty, Bacon, …)
 * and drinks. One tap = one made and sent off (it goes to the oldest order that needs it). Clear all marks
 * everything done. Refreshes every few seconds; new orders appear by themselves.
 */
export function Kitchen() {
  const [board, setBoard] = useState<KitchenBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Taps not yet confirmed by the server, per key (shown immediately). */
  const [pending, setPending] = useState<Record<string, number>>({});
  const [undo, setUndo] = useState<{ key: string; orderId: string; label: string }[]>([]);
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const inFlight = useRef(0);

  const load = useCallback(async () => {
    if (inFlight.current > 0) return; // a tap is on its way; its answer carries the fresh board
    try {
      const res = await fetch("/api/kitchen");
      if (res.status === 401) throw new Error("Signed out — unlock the app again.");
      if (!res.ok) throw new Error(`Could not load (${res.status})`);
      const d = await res.json();
      if (inFlight.current === 0) setBoard(d.board);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No connection — retrying…");
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  /** Sends actions one after another so quick taps stay in order. */
  function send(body: object, onOk?: (d: { orderId: string | null; board: KitchenBoard }) => void, onDone?: () => void) {
    inFlight.current++;
    chain.current = chain.current.then(async () => {
      try {
        const res = await fetch("/api/kitchen", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
        const d = await res.json().catch(() => ({}));
        if (res.ok) {
          setBoard(d.board);
          setError(null);
          onOk?.(d);
        } else setError(d.error ?? `Failed (${res.status})`);
      } catch {
        setError("No connection — that tap was not saved.");
      } finally {
        inFlight.current--;
        onDone?.();
      }
    });
  }

  function tick(t: KitchenTotal) {
    if ((pending[t.key] ?? 0) >= t.remaining) return;
    setPending((p) => ({ ...p, [t.key]: (p[t.key] ?? 0) + 1 }));
    send(
      { action: "tick", key: t.key },
      (d) => d.orderId && setUndo((u) => [...u.slice(-29), { key: t.key, orderId: d.orderId!, label: t.label }]),
      () => setPending((p) => ({ ...p, [t.key]: Math.max(0, (p[t.key] ?? 0) - 1) })),
    );
  }

  function undoLast() {
    const last = undo.at(-1);
    if (!last) return;
    setUndo((u) => u.slice(0, -1));
    send({ action: "untick", key: last.key, orderId: last.orderId });
  }

  function clearAll() {
    const left = board?.totals.reduce((n, t) => n + t.remaining, 0) ?? 0;
    if (!left || !window.confirm(`Mark everything on the screen (${left}) as done?`)) return;
    setUndo([]);
    send({ action: "clearAll" });
  }

  const shown = (board?.totals ?? []).map((t) => ({ ...t, left: t.remaining - (pending[t.key] ?? 0) })).filter((t) => t.left > 0);
  const food = shown.filter((t) => !t.isDrink);
  const drinks = shown.filter((t) => t.isDrink);

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-center gap-3 bg-ink px-3 py-2 text-white">
        <HomeButton tone="onColor" />
        <h1 className="text-2xl font-bold">Kitchen</h1>
        <div className="flex-1" />
        <PrinterBadge />
        <button onClick={undoLast} disabled={!undo.length} className="press h-12 rounded-full bg-white/15 px-4 font-semibold disabled:opacity-40">
          Undo{undo.at(-1) ? ` (${undo.at(-1)!.label})` : ""}
        </button>
        <button onClick={clearAll} disabled={!shown.length} className="press h-12 rounded-full bg-white/15 px-4 font-semibold disabled:opacity-40">
          Clear all
        </button>
        <Link
          href="/pos"
          onClick={(e) => {
            if (!navigator.onLine) {
              e.preventDefault();
              alert("No internet connection. Stay on this screen until it is back.");
            }
          }}
          className="press flex h-12 items-center rounded-full bg-store px-5 font-bold">
          POS
        </Link>
      </header>
      {error && <p className="bg-danger-soft px-4 py-2 text-center font-semibold text-danger">{error}</p>}

      <div className="flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 space-y-5 overflow-y-auto p-4">
          {!board && !error && <p className="text-muted">Loading…</p>}
          {board && shown.length === 0 && (
            <div className="flex h-full flex-col items-center justify-center text-muted">
              <p className="text-3xl font-bold">All caught up</p>
              <p>New orders appear here by themselves.</p>
            </div>
          )}
          {food.length > 0 && <Tiles title="Cook" items={food} onTick={tick} />}
          {drinks.length > 0 && <Tiles title="Drinks" items={drinks} onTick={tick} />}
          {shown.length > 0 && <p className="text-sm text-muted">Tap once for each one made and sent off. It is taken from the oldest order first.</p>}
        </main>

        {/* Queue: what each open order still needs, oldest (or due pre-order) first */}
        <aside className="hidden w-80 shrink-0 overflow-y-auto border-l border-line bg-sunken p-3 md:block">
          <h2 className="mb-2 px-1 font-bold">Up next ({board?.queue.length ?? 0})</h2>
          <ol className="space-y-2">
            {board?.queue.map((o) => (
              <li key={o.id} className="rounded-3xl bg-card p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-lg font-bold">#{o.number}</span>
                  <span className="text-sm text-muted">{o.time}</span>
                  {o.channel === "grab" && <span className="rounded-full bg-grab-soft px-2 py-0.5 text-xs font-bold text-grab-ink">Grab {o.grabRef}</span>}
                  {o.pickupTime && <span className="rounded-full bg-warn-soft px-2 py-0.5 text-xs font-bold">pick-up {o.pickupTime}</span>}
                </div>
                <ul className="mt-1 text-sm">
                  {o.tasks.map((t) => (
                    <li key={t.key} className={t.done >= t.need ? "text-slate-400 line-through" : ""}>
                      {t.need - t.done > 0 ? t.need - t.done : t.need} × {t.label}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          <div className="mt-3">
            <KeepAwake />
          </div>
        </aside>
      </div>
    </div>
  );
}

function Tiles({ title, items, onTick }: { title: string; items: (KitchenTotal & { left: number })[]; onTick: (t: KitchenTotal) => void }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-lg font-bold text-muted">{title}</h2>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-3">
        {items.map((t) => (
          <button
            key={t.key}
            onClick={() => onTick(t)}
            className={`press flex min-h-36 flex-col justify-between rounded-4xl p-4 text-left active:scale-95 ${t.isDrink ? "bg-grab-soft text-grab-ink" : "bg-card"}`}
          >
            <span className="text-xl font-bold leading-tight">{t.label}</span>
            <span className="text-6xl font-black tabular-nums">{t.left}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
