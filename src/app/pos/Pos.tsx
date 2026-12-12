"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConnectPrinterPrompt } from "@/components/ConnectPrinterPrompt";
import { HomeButton } from "@/components/HomeButton";
import { KeepAwake } from "@/components/KeepAwake";
import { PrinterBadge } from "@/components/PrinterBadge";
import { addToCart, cartItemCount, setLineQty, type CartLine } from "@/lib/cart";
import { formatPHP, pesosToCents } from "@/lib/money";
import { menuPriceBook, priceRange, variantIndex, variantPrice, type PosItem, type PosMenu } from "@/lib/pos-menu";
import { normalizeGrabRef, priceCart, type Channel } from "@/lib/pricing";
import { SERVICE_LABEL, type ServiceType } from "@/lib/receipt/model";

interface Draft {
  channel: Channel;
  lines: CartLine[];
  grabDigits: string;
  /** Store only, optional: Dine-in / Take-out (printed big on the receipt). Tap again to untick. */
  service: ServiceType | null;
  pickupTime: string;
  /** Idempotency key of the order being saved; kept until the save succeeds so retries never double-save. */
  orderId: string | null;
}

const DRAFT_KEY = "bt.posDraft";
const EMPTY: Draft = { channel: "store", lines: [], grabDigits: "", service: null, pickupTime: "", orderId: null };

function loadDraft(): Draft {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null");
    // The POS always opens in Store mode (even after a restart mid-Grab-order); the cart itself is kept.
    if (d && Array.isArray(d.lines)) return { ...EMPTY, ...d, channel: "store", grabDigits: "" };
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
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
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

  /** print=false: Store orders saved without a receipt. Grab orders always print. */
  async function save(print = true) {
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
          service: grab ? null : draft.service,
          pickupTime: draft.pickupTime || null,
          lines: draft.lines,
          expectedSubtotalCents: priced.subtotalCents,
          print: grab || print,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        // Back to Store after every order (a Grab order is a one-off).
        update(() => ({ ...EMPTY, channel: "store" }));
        setCash("");
        setCartOpen(false);
        const printed = grab || print;
        setNotice({
          kind: "ok",
          text: `Order #${data.order.number} saved${data.created ? "" : " (it was already saved)"}${printed ? " — receipt sent to printer" : " — no receipt"}`,
        });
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

  const tone = grab
    ? { bar: "bg-grab", soft: "bg-grab-soft text-grab-ink", ring: "ring-grab" }
    : { bar: "bg-store", soft: "bg-store-soft text-store-ink", ring: "ring-store" };
  const bar = tone.bar;
  const qtyOf = (variantId: string) => draft.lines.find((l) => l.variantId === variantId)?.qty ?? 0;
  const changeQty = (variantId: string, delta: number) =>
    update((d) => ({
      ...d,
      lines: delta > 0 ? addToCart(d.lines, variantId, delta) : setLineQty(d.lines, variantId, (d.lines.find((l) => l.variantId === variantId)?.qty ?? 0) + delta),
    }));
  const pickerCount = picker ? picker.variants.reduce((n, v) => n + qtyOf(v.id), 0) : 0;

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      {/* Top bar: colour shows the channel at a glance */}
      <header className={`${bar} flex items-center gap-3 px-3 py-2 text-white transition-colors duration-300`}>
        <HomeButton tone="onColor" />
        <div className="flex rounded-full bg-white/20 p-1" role="radiogroup" aria-label="Channel">
          {(["store", "grab"] as const).map((c) => (
            <button
              key={c}
              role="radio"
              aria-checked={draft.channel === c}
              onClick={() => update((d) => ({ ...d, channel: c }))}
              className={`h-12 min-w-24 rounded-full px-5 text-lg font-bold transition-colors ${
                draft.channel === c ? (c === "grab" ? "bg-card text-grab-ink" : "bg-card text-store-ink") : "text-white"
              }`}
            >
              {c === "store" ? "Store" : "Grab"}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        <PrinterBadge />
        <ConnectPrinterPrompt />
        <Link
          href="/kitchen"
          onClick={(e) => {
            if (!navigator.onLine) {
              e.preventDefault();
              alert("No internet connection. Stay on this screen until it is back.");
            }
          }}
          className="press flex h-12 items-center rounded-full bg-white/20 px-4 font-semibold">
          Kitchen
        </Link>
      </header>
      {!online && (
        <p className="bg-warn-soft px-4 py-2 text-center font-semibold text-ink">
          No internet — orders cannot be saved right now. Keep adding items; tap Save when the connection is back.
        </p>
      )}

      <div className="flex min-h-0 flex-1">
        {/* Menu */}
        <main className="flex min-w-0 flex-1 flex-col">
          {menuError && <p className="m-3 rounded-2xl bg-danger-soft p-4 text-danger">{menuError}</p>}
          {!menu && !menuError && <p className="m-6 text-muted">Loading menu…</p>}
          {menu && (
            <>
              <nav className="flex gap-2 overflow-x-auto px-3 pt-3 pb-1">
                {menu.categories.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setCat(c.id)}
                    className={`press h-12 shrink-0 rounded-full px-6 text-lg font-semibold ${activeCat?.id === c.id ? tone.soft : "bg-sunken text-slate-700"}`}
                  >
                    {c.name}
                  </button>
                ))}
              </nav>
              <div className="grid flex-1 auto-rows-min grid-cols-2 gap-3 overflow-y-auto p-3 pb-24 sm:grid-cols-3 xl:grid-cols-4 md:pb-3">
                {activeCat?.items.map((item) => {
                  const range = priceRange(item, draft.channel);
                  const inCart = item.variants.reduce((n, v) => n + qtyOf(v.id), 0);
                  return (
                    <button
                      key={item.id}
                      onClick={() => tapItem(item)}
                      disabled={!range}
                      className={`press relative flex min-h-28 flex-col justify-between rounded-3xl bg-card p-4 text-left active:bg-sunken disabled:opacity-40 ${inCart ? `ring-2 ${tone.ring}` : ""}`}
                    >
                      <span className="pr-8 text-lg font-bold leading-tight">{item.name}</span>
                      <span className="text-muted">
                        {range ? (range.min === range.max ? formatPHP(range.min) : `${formatPHP(range.min)} – ${formatPHP(range.max)}`) : "Not on Grab"}
                        {item.variants.length > 1 && <span className="text-slate-400"> · {item.variants.length} options</span>}
                      </span>
                      {inCart > 0 && (
                        <span className={`${bar} absolute right-3 top-3 flex h-8 min-w-8 items-center justify-center rounded-full px-2 font-bold text-white`}>{inCart}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </main>

        {/* Cart: side panel on iPad, full screen sheet on iPhone */}
        <aside className={`${cartOpen ? "fixed inset-0 z-30 flex" : "hidden"} w-full flex-col bg-card md:static md:z-auto md:my-3 md:mr-3 md:flex md:w-[370px] md:rounded-4xl`}>
          <div className="flex items-center justify-between px-5 pt-4 pb-2">
            <h2 className="text-xl font-bold">
              {grab ? "Grab order" : "Store order"} {count > 0 && <span className="text-muted">· {count}</span>}
            </h2>
            <div className="flex gap-2">
              {draft.lines.length > 0 && (
                <button onClick={clearCart} className="press rounded-full px-4 py-2 font-semibold text-danger active:bg-danger-soft">
                  Clear
                </button>
              )}
              <button onClick={() => setCartOpen(false)} className="press rounded-full bg-sunken px-4 py-2 md:hidden">
                Menu
              </button>
            </div>
          </div>

          {notice && (
            <p className={`mx-3 mt-1 rounded-2xl p-3 font-semibold ${notice.kind === "ok" ? "bg-ok-soft text-grab-ink" : "bg-danger-soft text-danger"}`}>{notice.text}</p>
          )}

          {grab && (
            <label className="mx-3 mt-2 block rounded-3xl bg-grab-soft p-4">
              <span className="text-sm font-semibold text-grab-ink">Grab booking number (required)</span>
              <div className="mt-1 flex items-center text-2xl font-bold text-grab-ink">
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
                  className="w-full rounded-xl bg-card px-3 py-1 text-ink outline-none"
                />
              </div>
            </label>
          )}

          {!grab && (
            <div className="mx-3 mt-2 rounded-3xl bg-store-soft p-4">
              <span className="text-sm font-semibold text-store-ink">Dine-in or take-out (optional)</span>
              <div className="mt-1 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Dine-in or take-out">
                {(["dine_in", "take_out"] as const).map((s) => {
                  const on = draft.service === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => update((d) => ({ ...d, service: d.service === s ? null : s }))}
                      className={`press flex h-12 items-center justify-center gap-2 rounded-xl text-lg font-bold ${on ? "bg-store text-white" : "bg-card text-ink"}`}
                    >
                      <span aria-hidden className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${on ? "border-white" : "border-slate-300"}`}>
                        {on && <span className="h-2.5 w-2.5 rounded-full bg-white" />}
                      </span>
                      {SERVICE_LABEL[s]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <ul className="flex-1 divide-y divide-line overflow-y-auto px-4">
            {draft.lines.length === 0 && <li className="py-10 text-center text-slate-400">Tap items to add them</li>}
            {draft.lines.map((l) => {
              const v = variants.get(l.variantId);
              const unit = v ? variantPrice(v, draft.channel) : null;
              const bad = unavailable.has(l.variantId);
              return (
                <li key={l.variantId} className={`flex items-center gap-2 py-2 ${bad ? "text-danger" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold leading-tight">{v?.name ?? l.variantId}</div>
                    <div className="text-sm text-muted">{bad ? (grab ? "Not on Grab — remove" : "Not available — remove") : unit !== null && formatPHP(unit * l.qty)}</div>
                  </div>
                  <QtyStepper qty={l.qty} onLess={() => changeQty(l.variantId, -1)} onMore={() => changeQty(l.variantId, 1)} />
                </li>
              );
            })}
          </ul>

          <div className="space-y-3 p-4">
            <div className="flex gap-2">
              <label className="flex flex-1 items-center gap-2 text-sm text-muted">
                Pick-up
                <input
                  type="time"
                  value={draft.pickupTime}
                  onChange={(e) => {
                    const pickupTime = e.target.value;
                    update((d) => ({ ...d, pickupTime }));
                  }}
                  className="flex-1 rounded-xl bg-sunken px-2 py-2 text-ink"
                />
              </label>
              <label className="flex flex-1 items-center gap-2 text-sm text-muted">
                Cash
                <input inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value)} placeholder="₱" className="w-full rounded-xl bg-sunken px-3 py-2 text-ink" />
              </label>
            </div>
            {changeCents !== null && (
              <p className={`text-right font-semibold ${changeCents < 0 ? "text-danger" : "text-slate-700"}`}>
                {changeCents < 0 ? `Short ${formatPHP(-changeCents)}` : `Change ${formatPHP(changeCents)}`}
              </p>
            )}
            <div className="flex items-baseline justify-between">
              <span className="text-lg text-muted">Total</span>
              <span className="text-4xl font-bold tracking-tight">{formatPHP(priced.subtotalCents)}</span>
            </div>
            <div className="flex gap-2">
              {!grab && (
                <button
                  onClick={() => save(false)}
                  disabled={saving || draft.lines.length === 0 || !menu}
                  className="press h-16 w-28 shrink-0 rounded-full bg-store-soft text-lg font-bold text-store-ink disabled:opacity-40"
                >
                  Save
                </button>
              )}
              <button
                onClick={() => save(true)}
                disabled={saving || draft.lines.length === 0 || !menu}
                className={`${bar} press h-16 min-w-0 flex-1 rounded-full text-xl font-bold text-white disabled:opacity-40`}
              >
                {saving ? "Saving…" : grab && !grabRef ? "Enter GF- number to save" : "Save & print"}
              </button>
            </div>
            <KeepAwake />
          </div>
        </aside>
      </div>

      {/* iPhone: cart button */}
      {!cartOpen && (
        <button onClick={() => setCartOpen(true)} className={`${bar} press fixed inset-x-3 bottom-3 z-20 flex h-16 items-center justify-between rounded-full px-6 text-lg font-bold text-white shadow-lg md:hidden`}>
          <span>{count ? `View order · ${count}` : "View order"}</span>
          <span>{formatPHP(priced.subtotalCents)}</span>
        </button>
      )}
      {!cartOpen && notice && (
        <p
          className={`fixed inset-x-3 bottom-20 z-20 rounded-2xl p-3 font-semibold shadow md:hidden ${notice.kind === "ok" ? "bg-ok-soft text-grab-ink" : "bg-danger-soft text-danger"}`}
        >
          {notice.text}
        </p>
      )}

      {/* Option picker: stays open so several of the same item can be added; each tap adds one. */}
      {picker && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/30 sm:items-center" onClick={() => setPicker(null)}>
          <div className="w-full max-w-xl rounded-t-4xl bg-card p-5 sm:rounded-4xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-2xl font-bold">{picker.name}</h3>
            <p className="mb-4 text-sm text-muted">Each tap adds one — tap again for more. − takes one off.</p>
            <div className="grid max-h-[60dvh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3">
              {picker.variants.map((v) => {
                const price = variantPrice(v, draft.channel);
                const q = qtyOf(v.id);
                return (
                  <div key={v.id} className="relative">
                    <button
                      disabled={price === null}
                      onClick={() => changeQty(v.id, 1)}
                      className={`press flex min-h-24 w-full flex-col justify-center rounded-3xl p-4 text-left disabled:opacity-40 ${q ? tone.soft : "bg-sunken"}`}
                    >
                      <span className="pr-8 text-lg font-bold leading-tight">{v.label ?? v.name}</span>
                      <span className="opacity-75">{price === null ? "Not on Grab" : formatPHP(price)}</span>
                    </button>
                    {q > 0 && (
                      <>
                        <span className={`${bar} pointer-events-none absolute right-3 top-3 flex h-8 min-w-8 items-center justify-center rounded-full px-2 font-bold text-white`}>{q}</span>
                        <button
                          onClick={() => changeQty(v.id, -1)}
                          aria-label={`One less ${v.label ?? v.name}`}
                          className="press absolute right-2 bottom-2 flex h-10 w-10 items-center justify-center rounded-full bg-card text-2xl font-bold text-ink"
                        >
                          −
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
            <button onClick={() => setPicker(null)} className={`${bar} press mt-4 h-14 w-full rounded-full text-lg font-bold text-white`}>
              {pickerCount ? `Done · ${pickerCount} in order` : "Done"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function QtyStepper({ qty, onLess, onMore }: { qty: number; onLess: () => void; onMore: () => void }) {
  return (
    <div className="flex items-center rounded-full bg-sunken p-1">
      <button onClick={onLess} className="press h-10 w-10 rounded-full text-2xl font-bold active:bg-line" aria-label="Less">
        −
      </button>
      <span className="w-8 text-center text-lg font-bold">{qty}</span>
      <button onClick={onMore} className="press h-10 w-10 rounded-full bg-card text-2xl font-bold" aria-label="More">
        +
      </button>
    </div>
  );
}
