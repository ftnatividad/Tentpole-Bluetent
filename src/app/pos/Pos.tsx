"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KeepAwake } from "@/components/KeepAwake";
import { PrinterBadge } from "@/components/PrinterBadge";
import { addToCart, cartItemCount, setLineQty, type CartLine } from "@/lib/cart";
import { formatPHP, pesosToCents } from "@/lib/money";
import { menuPriceBook, priceRange, variantIndex, variantPrice, type PosItem, type PosMenu } from "@/lib/pos-menu";
import { normalizeGrabRef, priceCart, type Channel } from "@/lib/pricing";

interface Draft {
  channel: Channel;
  lines: CartLine[];
  grabDigits: string;
  pickupTime: string;
  /** Idempotency key of the order being saved; kept until the save succeeds so retries never double-save. */
  orderId: string | null;
}

const DRAFT_KEY = "bt.posDraft";
const EMPTY: Draft = { channel: "store", lines: [], grabDigits: "", pickupTime: "", orderId: null };

function loadDraft(): Draft {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null");
    if (d && Array.isArray(d.lines)) return { ...EMPTY, ...d };
  } catch {}
  return EMPTY;
}

type Notice = { kind: "ok" | "error"; text: string } | null;

/** Client-only POS (loaded with ssr:false). Fast order entry is the #1 priority: one tap per item where possible. */
export function Pos() {
  const [menu, setMenu] = useState<PosMenu | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(loadDraft);
  const [cat, setCat] = useState<string | null>(null);
  const [picker, setPicker] = useState<PosItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [cash, setCash] = useState("");
  const grabInput = useRef<HTMLInputElement>(null);

  const loadMenu = useCallback(async () => {
    try {
      const res = await fetch("/api/menu");
      if (res.status === 401) throw new Error("Signed out — unlock the app again.");
      if (!res.ok) throw new Error(`Menu could not load (${res.status}).`);
      setMenu((await res.json()).menu);
      setMenuError(null);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : "Menu could not load. Check the internet connection.");
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(loadMenu, 0);
    const refresh = setInterval(loadMenu, 5 * 60_000); // pick up price changes during the day
    return () => {
      clearTimeout(first);
      clearInterval(refresh);
    };
  }, [loadMenu]);

  useEffect(() => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  }, [draft]);

  useEffect(() => {
    if (notice?.kind !== "ok") return;
    const t = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  const book = useMemo(() => (menu ? menuPriceBook(menu) : new Map()), [menu]);
  const variants = useMemo(() => (menu ? variantIndex(menu) : new Map()), [menu]);
  const priced = useMemo(() => priceCart(draft.lines, draft.channel, book), [draft.lines, draft.channel, book]);
  const unavailable = new Set(priced.unavailable);
  const grab = draft.channel === "grab";
  const grabRef = normalizeGrabRef(draft.grabDigits);
  const count = cartItemCount(draft.lines);
  const activeCat = menu?.categories.find((c) => c.id === cat) ?? menu?.categories[0] ?? null;

  let changeCents: number | null = null;
  try {
    if (cash.trim()) changeCents = pesosToCents(cash) - priced.subtotalCents;
  } catch {
    changeCents = null;
  }

  const update = (fn: (d: Draft) => Draft) => setDraft((d) => fn(d));
  const add = (variantId: string) => update((d) => ({ ...d, lines: addToCart(d.lines, variantId) }));

  function tapItem(item: PosItem) {
    const sellable = item.variants.filter((v) => variantPrice(v, draft.channel) !== null);
    if (item.variants.length === 1 && sellable.length === 1) add(sellable[0].id);
    else setPicker(item);
  }

  function clearCart() {
    if (draft.lines.length && !window.confirm("Clear this order?")) return;
    update((d) => ({ ...EMPTY, channel: d.channel }));
    setCash("");
  }

  async function save() {
    if (!menu || saving || draft.lines.length === 0) return;
    if (priced.unavailable.length) {
      setNotice({ kind: "error", text: "Remove the items marked “Not on Grab” first." });
      return;
    }
    if (grab && !grabRef) {
      setNotice({ kind: "error", text: "Enter the Grab booking number (GF-…)." });
      setCartOpen(true);
      grabInput.current?.focus();
      return;
    }
    const id = draft.orderId ?? crypto.randomUUID();
    if (!draft.orderId) update((d) => ({ ...d, orderId: id }));
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id,
          channel: draft.channel,
          grabRef: grab ? draft.grabDigits : null,
          pickupTime: draft.pickupTime || null,
          lines: draft.lines,
          expectedSubtotalCents: priced.subtotalCents,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        update((d) => ({ ...EMPTY, channel: d.channel }));
        setCash("");
        setCartOpen(false);
        setNotice({ kind: "ok", text: `Order #${data.order.number} saved${data.created ? "" : " (it was already saved)"} — receipt sent to printer` });
      } else if (res.status === 401) {
        setNotice({ kind: "error", text: "Signed out — unlock the app again (the order is kept here)." });
      } else {
        if (data.code === "PRICE_CHANGED") void loadMenu();
        setNotice({ kind: "error", text: data.error ?? `Could not save (error ${res.status}).` });
      }
    } catch {
      setNotice({ kind: "error", text: "No connection — the order is NOT saved yet. Tap Save again; it will never save twice." });
    } finally {
      setSaving(false);
    }
  }

  const bar = grab ? "bg-green-700" : "bg-blue-900";

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      {/* Top bar: colour shows the channel at a glance */}
      <header className={`${bar} flex items-center gap-2 px-3 py-2 text-white transition-colors`}>
        <Link href="/" className="rounded-lg px-2 py-2 text-lg" aria-label="Home">
          ⌂
        </Link>
        <div className="flex rounded-xl bg-white/15 p-1" role="radiogroup" aria-label="Channel">
          {(["store", "grab"] as const).map((c) => (
            <button
              key={c}
              role="radio"
              aria-checked={draft.channel === c}
              onClick={() => update((d) => ({ ...d, channel: c }))}
              className={`h-12 min-w-24 rounded-lg px-4 text-lg font-bold ${draft.channel === c ? "bg-white text-slate-900" : "text-white"}`}
            >
              {c === "store" ? "Store" : "Grab"}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        <PrinterBadge />
        <Link href="/orders" className="rounded-lg bg-white/15 px-3 py-3 font-semibold">
          Orders
        </Link>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Menu */}
        <main className="flex min-w-0 flex-1 flex-col">
          {menuError && <p className="m-3 rounded-lg bg-red-50 p-3 text-red-700">{menuError}</p>}
          {!menu && !menuError && <p className="m-6 text-slate-500">Loading menu…</p>}
          {menu && (
            <>
              <nav className="flex gap-2 overflow-x-auto border-b bg-white px-3 py-2">
                {menu.categories.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setCat(c.id)}
                    className={`h-12 shrink-0 rounded-xl px-5 text-lg font-semibold ${activeCat?.id === c.id ? "bg-slate-900 text-white" : "bg-slate-100"}`}
                  >
                    {c.name}
                  </button>
                ))}
              </nav>
              <div className="grid flex-1 auto-rows-min grid-cols-2 gap-3 overflow-y-auto p-3 pb-24 sm:grid-cols-3 xl:grid-cols-4 md:pb-3">
                {activeCat?.items.map((item) => {
                  const range = priceRange(item, draft.channel);
                  const inCart = draft.lines.filter((l) => item.variants.some((v) => v.id === l.variantId)).reduce((n, l) => n + l.qty, 0);
                  return (
                    <button
                      key={item.id}
                      onClick={() => tapItem(item)}
                      disabled={!range}
                      className="relative flex min-h-28 flex-col justify-between rounded-2xl bg-white p-3 text-left shadow active:scale-[0.98] active:bg-slate-100 disabled:opacity-40"
                    >
                      <span className="text-lg font-bold leading-tight">{item.name}</span>
                      <span className="text-slate-600">
                        {range ? (range.min === range.max ? formatPHP(range.min) : `${formatPHP(range.min)} – ${formatPHP(range.max)}`) : "Not on Grab"}
                        {item.variants.length > 1 && <span className="text-slate-400"> · {item.variants.length} options</span>}
                      </span>
                      {inCart > 0 && (
                        <span className={`${bar} absolute right-2 top-2 flex h-8 min-w-8 items-center justify-center rounded-full px-2 font-bold text-white`}>{inCart}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </main>

        {/* Cart: side panel on iPad, full screen sheet on iPhone */}
        <aside className={`${cartOpen ? "fixed inset-0 z-30 flex" : "hidden"} w-full flex-col bg-white md:static md:z-auto md:flex md:w-[370px] md:border-l`}>
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="text-xl font-bold">
              {grab ? "Grab order" : "Store order"} {count > 0 && <span className="text-slate-500">· {count}</span>}
            </h2>
            <div className="flex gap-2">
              {draft.lines.length > 0 && (
                <button onClick={clearCart} className="rounded-lg px-3 py-2 text-red-700">
                  Clear
                </button>
              )}
              <button onClick={() => setCartOpen(false)} className="rounded-lg bg-slate-100 px-3 py-2 md:hidden">
                Menu
              </button>
            </div>
          </div>

          {notice && (
            <p className={`mx-3 mt-3 rounded-lg p-3 font-semibold ${notice.kind === "ok" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}>{notice.text}</p>
          )}

          {grab && (
            <label className="mx-3 mt-3 block rounded-xl border-2 border-green-700 p-3">
              <span className="text-sm font-semibold text-green-800">Grab booking number (required)</span>
              <div className="mt-1 flex items-center text-2xl font-bold">
                <span className="mr-1">GF-</span>
                <input
                  ref={grabInput}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={draft.grabDigits}
                  onChange={(e) => {
                    const grabDigits = e.target.value.replace(/\D/g, "").slice(0, 12);
                    update((d) => ({ ...d, grabDigits }));
                  }}
                  placeholder="123"
                  className="w-full rounded-lg bg-slate-50 px-2 py-1 outline-none"
                />
              </div>
            </label>
          )}

          <ul className="flex-1 divide-y overflow-y-auto px-3">
            {draft.lines.length === 0 && <li className="py-8 text-center text-slate-400">Tap items to add them</li>}
            {draft.lines.map((l) => {
              const v = variants.get(l.variantId);
              const unit = v ? variantPrice(v, draft.channel) : null;
              const bad = unavailable.has(l.variantId);
              return (
                <li key={l.variantId} className={`flex items-center gap-2 py-2 ${bad ? "text-red-700" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold leading-tight">{v?.name ?? l.variantId}</div>
                    <div className="text-sm text-slate-500">{bad ? (grab ? "Not on Grab — remove" : "Not available — remove") : unit !== null && formatPHP(unit * l.qty)}</div>
                  </div>
                  <button
                    onClick={() => update((d) => ({ ...d, lines: setLineQty(d.lines, l.variantId, l.qty - 1) }))}
                    className="h-11 w-11 rounded-xl bg-slate-100 text-2xl font-bold"
                    aria-label="Less"
                  >
                    −
                  </button>
                  <span className="w-7 text-center text-lg font-bold">{l.qty}</span>
                  <button
                    onClick={() => update((d) => ({ ...d, lines: setLineQty(d.lines, l.variantId, l.qty + 1) }))}
                    className="h-11 w-11 rounded-xl bg-slate-100 text-2xl font-bold"
                    aria-label="More"
                  >
                    +
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="space-y-2 border-t p-3">
            <div className="flex gap-2">
              <label className="flex flex-1 items-center gap-2 text-sm text-slate-600">
                Pick-up
                <input
                  type="time"
                  value={draft.pickupTime}
                  onChange={(e) => {
                    const pickupTime = e.target.value;
                    update((d) => ({ ...d, pickupTime }));
                  }}
                  className="flex-1 rounded-lg border px-2 py-2"
                />
              </label>
              <label className="flex flex-1 items-center gap-2 text-sm text-slate-600">
                Cash
                <input inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value)} placeholder="₱" className="w-full rounded-lg border px-2 py-2" />
              </label>
            </div>
            {changeCents !== null && (
              <p className={`text-right font-semibold ${changeCents < 0 ? "text-red-700" : "text-slate-700"}`}>
                {changeCents < 0 ? `Short ${formatPHP(-changeCents)}` : `Change ${formatPHP(changeCents)}`}
              </p>
            )}
            <div className="flex items-baseline justify-between">
              <span className="text-lg">Total</span>
              <span className="text-3xl font-bold">{formatPHP(priced.subtotalCents)}</span>
            </div>
            <button
              onClick={save}
              disabled={saving || draft.lines.length === 0 || !menu}
              className={`${bar} h-16 w-full rounded-2xl text-xl font-bold text-white disabled:opacity-40`}
            >
              {saving ? "Saving…" : grab && !grabRef ? "Enter GF- number to save" : "Save & print"}
            </button>
            <KeepAwake />
          </div>
        </aside>
      </div>

      {/* iPhone: cart button */}
      {!cartOpen && (
        <button onClick={() => setCartOpen(true)} className={`${bar} fixed inset-x-3 bottom-3 z-20 flex h-16 items-center justify-between rounded-2xl px-5 text-lg font-bold text-white shadow-lg md:hidden`}>
          <span>{count ? `View order · ${count}` : "View order"}</span>
          <span>{formatPHP(priced.subtotalCents)}</span>
        </button>
      )}
      {!cartOpen && notice && (
        <p
          className={`fixed inset-x-3 bottom-20 z-20 rounded-lg p-3 font-semibold shadow md:hidden ${notice.kind === "ok" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}
        >
          {notice.text}
        </p>
      )}

      {/* Option picker */}
      {picker && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setPicker(null)}>
          <div className="w-full max-w-lg rounded-t-3xl bg-white p-4 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-2xl font-bold">{picker.name}</h3>
              <button onClick={() => setPicker(null)} className="rounded-lg bg-slate-100 px-4 py-2">
                Close
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {picker.variants.map((v) => {
                const price = variantPrice(v, draft.channel);
                return (
                  <button
                    key={v.id}
                    disabled={price === null}
                    onClick={() => {
                      add(v.id);
                      setPicker(null);
                    }}
                    className="flex min-h-20 flex-col justify-center rounded-2xl border-2 border-slate-200 p-3 text-left active:bg-slate-100 disabled:opacity-40"
                  >
                    <span className="text-lg font-bold leading-tight">{v.label ?? v.name}</span>
                    <span className="text-slate-600">{price === null ? "Not on Grab" : formatPHP(price)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
