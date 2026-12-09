"use client";

import { useState } from "react";
import { addDays, businessDateOf } from "@/lib/business-date";
import { centsToPesoString, formatPHP, suggestGrabPriceCents } from "@/lib/money";
import type { AdminMenu, AdminPrice, AdminVariant } from "@/server/admin/menu";
import { AdminHeader, Banner, btnPrimary, btnTonal, Field, inputCls, Sheet, Toggle, UpDown, useAdminData } from "../ui";

type Item = AdminMenu["items"][number];

const when = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Manila", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Admin: menu items, their options (each = one product ID), Store/Grab prices with start dates, On Grab. */
export function MenuAdmin() {
  const { data, error, setError, busy, saved, act } = useAdminData<AdminMenu>("/api/admin/menu", "menu");
  const [cat, setCat] = useState("burgers");
  const [selected, setSelected] = useState<string | null>(null);
  const [itemSheet, setItemSheet] = useState<Item | "new" | null>(null);
  /** Product ID of the option being edited, "new", or null. */
  const [optionSheet, setOptionSheet] = useState<string | null>(null);

  const [showHidden, setShowHidden] = useState(false);
  const inCat = data?.items.filter((i) => i.categoryId === cat) ?? [];
  const hiddenCount = inCat.filter((i) => !i.active).length;
  const items = showHidden ? inCat : inCat.filter((i) => i.active || i.id === selected);
  const item = data?.items.find((i) => i.id === selected) ?? null;
  const options = data?.variants.filter((v) => v.menuItemId === item?.id) ?? [];
  const openVariant = optionSheet && optionSheet !== "new" ? (data?.variants.find((v) => v.productId === optionSheet) ?? null) : null;

  return (
    <div className="flex min-h-dvh flex-col">
      <AdminHeader title="Menu & prices" />
      {!data && !error && <p className="p-6 text-muted">Loading…</p>}
      {data && (
        <div className="grid flex-1 gap-4 p-4 pt-0 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          {/* Items */}
          <section className="space-y-3">
            <nav className="flex flex-wrap gap-2">
              {data.categories.map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    setCat(c.id);
                    setSelected(null);
                  }}
                  className={`press h-11 rounded-full px-5 font-semibold ${cat === c.id ? "bg-store-soft text-store-ink" : "bg-sunken"}`}
                >
                  {c.name}
                </button>
              ))}
            </nav>
            <ul className="space-y-2">
              {items.map((i) => {
                const n = data.variants.filter((v) => v.menuItemId === i.id && v.active).length;
                return (
                  <li key={i.id} className={`flex items-center gap-2 rounded-3xl p-2 pl-4 ${selected === i.id ? "bg-store-soft" : "bg-card"}`}>
                    <button className="min-w-0 flex-1 py-2 text-left" onClick={() => setSelected(i.id)}>
                      <span className={`block font-bold ${i.active ? "" : "text-slate-400 line-through"}`}>{i.name}</span>
                      <span className="text-sm text-muted">
                        {n} {n === 1 ? "option" : "options"}
                        {!i.active && " · hidden from POS"}
                      </span>
                    </button>
                    <UpDown disabled={busy} onUp={() => act({ action: "move", kind: "item", id: i.id, dir: -1 }, "Moved")} onDown={() => act({ action: "move", kind: "item", id: i.id, dir: 1 }, "Moved")} />
                  </li>
                );
              })}
              {items.length === 0 && <li className="rounded-3xl bg-card p-5 text-muted">Nothing here yet.</li>}
            </ul>
            {hiddenCount > 0 && (
              <button onClick={() => setShowHidden(!showHidden)} className="w-full py-1 text-sm font-semibold text-muted">
                {showHidden ? "Hide" : "Show"} {hiddenCount} hidden / discontinued
              </button>
            )}
            <button onClick={() => setItemSheet("new")} className={`${btnPrimary} w-full`}>
              + New {cat === "add-ons" ? "add-on" : "item"}
            </button>
          </section>

          {/* Selected item */}
          <section>
            {!item && <p className="rounded-4xl bg-card p-6 text-muted">Pick an item on the left to see its options and prices.</p>}
            {item && (
              <div className="space-y-3 rounded-4xl bg-card p-5">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="flex-1 text-2xl font-bold">{item.name}</h2>
                  <button onClick={() => setItemSheet(item)} className={btnTonal}>
                    Edit item
                  </button>
                </div>
                {!item.active && <p className="rounded-2xl bg-warn-soft p-3 text-sm">This item is hidden from the POS.</p>}
                <ul className="space-y-2">
                  {options.map((v) => (
                    <li key={v.productId} className="flex items-center gap-2 rounded-3xl bg-sunken p-2 pl-4">
                      <button className="min-w-0 flex-1 py-1 text-left" onClick={() => setOptionSheet(v.productId)}>
                        <span className={`block font-bold ${v.active ? "" : "text-slate-400 line-through"}`}>
                          {v.optionLabel ?? v.displayName} <span className="text-xs font-normal text-muted">{v.productId}</span>
                        </span>
                        <span className="flex flex-wrap gap-x-3 text-sm">
                          <span className="text-store-ink">Store {v.current.store !== null ? formatPHP(v.current.store) : "—"}</span>
                          <span className="text-grab-ink">{v.grabAvailable ? `Grab ${v.current.grab !== null ? formatPHP(v.current.grab) : "— (no price)"}` : "Not on Grab"}</span>
                          {v.prices.some((p) => p.scheduled) && <span className="font-semibold text-warn">price change scheduled</span>}
                        </span>
                      </button>
                      <UpDown
                        disabled={busy}
                        onUp={() => act({ action: "move", kind: "variant", id: v.productId, dir: -1 }, "Moved")}
                        onDown={() => act({ action: "move", kind: "variant", id: v.productId, dir: 1 }, "Moved")}
                      />
                    </li>
                  ))}
                  {options.length === 0 && <li className="rounded-3xl bg-warn-soft p-4 text-sm">No options yet — add one so the item can be sold.</li>}
                </ul>
                <button onClick={() => setOptionSheet("new")} className={`${btnTonal} w-full`}>
                  + Add option
                </button>
                <p className="px-1 text-xs text-muted">
                  Each option is one sellable thing with its own product ID and its own Store and Grab price. An item with one option (e.g. Chicken
                  Sandwich) can leave the option label blank.
                </p>
              </div>
            )}
          </section>
        </div>
      )}

      {itemSheet && data && (
        <ItemSheet
          item={itemSheet === "new" ? null : itemSheet}
          categories={data.categories}
          defaultCategory={cat}
          busy={busy}
          onClose={() => setItemSheet(null)}
          onSave={async (body) => {
            const r = await act({ action: "saveItem", ...body });
            if (r) {
              setItemSheet(null);
              if (r.id) {
                setSelected(r.id);
                setCat(body.categoryId);
              }
            }
          }}
        />
      )}

      {optionSheet && item && data && (optionSheet === "new" || openVariant) && (
        <OptionSheet
          key={optionSheet}
          item={item}
          variant={optionSheet === "new" ? null : openVariant}
          markup={data.grabMarkupPct}
          busy={busy}
          act={act}
          onClose={() => setOptionSheet(null)}
          onCreated={(id) => setOptionSheet(id)}
        />
      )}

      <Banner error={error} saved={saved} onClose={() => setError(null)} />
    </div>
  );
}

function ItemSheet({
  item,
  categories,
  defaultCategory,
  busy,
  onClose,
  onSave,
}: {
  item: Item | null;
  categories: AdminMenu["categories"];
  defaultCategory: string;
  busy: boolean;
  onClose: () => void;
  onSave: (body: { id: string | null; name: string; categoryId: string; active: boolean }) => void;
}) {
  const [name, setName] = useState(item?.name ?? "");
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? defaultCategory);
  const [active, setActive] = useState(item?.active ?? true);
  return (
    <Sheet title={item ? `Edit ${item.name}` : "New menu item"} onClose={onClose}>
      <div className="space-y-4">
        <Field label="Name on the POS tile">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={inputCls} autoFocus={!item} />
        </Field>
        <Field label="Category">
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategoryId(c.id)}
                className={`press h-11 rounded-full px-5 font-semibold ${categoryId === c.id ? "bg-store text-white" : "bg-sunken"}`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </Field>
        <Toggle checked={active} onChange={setActive} label={active ? "Shown on the POS" : "Hidden from the POS"} />
        <button disabled={busy || !name.trim()} onClick={() => onSave({ id: item?.id ?? null, name: name.trim(), categoryId, active })} className={`${btnPrimary} w-full`}>
          {item ? "Save item" : "Create item"}
        </button>
        {!item && <p className="text-sm text-muted">Next, add its options (sizes, flavours…) and their prices.</p>}
      </div>
    </Sheet>
  );
}

function OptionSheet({
  item,
  variant,
  markup,
  busy,
  act,
  onClose,
  onCreated,
}: {
  item: Item;
  variant: AdminVariant | null;
  markup: number;
  busy: boolean;
  act: (body: unknown, ok?: string) => Promise<{ id?: string } | null>;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [label, setLabel] = useState(variant?.optionLabel ?? "");
  const [display, setDisplay] = useState(variant?.displayName ?? "");
  const [displayTouched, setDisplayTouched] = useState(!!variant);
  const [active, setActive] = useState(variant?.active ?? true);
  const [onGrab, setOnGrab] = useState(variant?.grabAvailable ?? true);
  const displayName = displayTouched ? display : [label.trim(), item.name].filter(Boolean).join(" ");

  async function save() {
    const r = await act({
      action: "saveVariant",
      productId: variant?.productId ?? null,
      menuItemId: item.id,
      optionLabel: label.trim() || null,
      displayName: displayName.trim(),
      active,
      grabAvailable: onGrab,
    });
    if (r?.id && !variant) onCreated(r.id);
  }

  return (
    <Sheet title={variant ? `${item.name} · ${variant.optionLabel ?? variant.displayName}` : `New option for ${item.name}`} onClose={onClose}>
      <div className="space-y-4">
        {variant && <p className="text-sm text-muted">Product ID {variant.productId} (fixed)</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Option label (button in the picker)" hint="e.g. Double, Mango, with Chili. Blank = no options">
            <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} className={inputCls} />
          </Field>
          <Field label="Full name (cart, receipt, reports)" hint="e.g. Double Burger Fries">
            <input
              value={displayName}
              onChange={(e) => {
                setDisplayTouched(true);
                setDisplay(e.target.value);
              }}
              maxLength={60}
              className={inputCls}
            />
          </Field>
        </div>
        <div className="flex flex-wrap gap-6">
          <Toggle checked={active} onChange={setActive} label={active ? "Sold" : "Not sold (hidden)"} />
          <Toggle checked={onGrab} onChange={setOnGrab} label={onGrab ? "On Grab" : "Not on Grab (Store only)"} />
        </div>
        <button disabled={busy || !displayName.trim()} onClick={save} className={`${btnPrimary} w-full`}>
          {variant ? "Save option" : "Create option"}
        </button>

        {variant && (
          <>
            <PriceEditor variant={variant} channel="store" markup={markup} busy={busy} act={act} />
            <PriceEditor variant={variant} channel="grab" markup={markup} busy={busy} act={act} />
            <PriceHistory prices={variant.prices} busy={busy} onCancel={(id) => act({ action: "cancelPrice", priceId: id }, "Scheduled price cancelled")} />
          </>
        )}
        {!variant && <p className="text-sm text-muted">After creating it you can set its Store and Grab prices.</p>}
      </div>
    </Sheet>
  );
}

function PriceEditor({
  variant,
  channel,
  markup,
  busy,
  act,
}: {
  variant: AdminVariant;
  channel: "store" | "grab";
  markup: number;
  busy: boolean;
  act: (body: unknown, ok?: string) => Promise<unknown>;
}) {
  const tomorrow = addDays(businessDateOf(new Date()), 1);
  const [pesos, setPesos] = useState("");
  const [mode, setMode] = useState<"now" | "date">("now");
  const [date, setDate] = useState(tomorrow);
  const [pct, setPct] = useState(String(markup));
  const current = variant.current[channel];
  const grab = channel === "grab";
  const tone = grab ? "bg-grab-soft text-grab-ink" : "bg-store-soft text-store-ink";

  async function save() {
    const ok = await act(
      { action: "setPrice", variantId: variant.productId, channel, pesos, from: mode === "now" ? "now" : date },
      mode === "now" ? `${grab ? "Grab" : "Store"} price changed` : `${grab ? "Grab" : "Store"} price scheduled for ${date}`,
    );
    if (ok) setPesos("");
  }

  function suggest() {
    if (variant.current.store === null) return;
    const n = Number(pct);
    if (!Number.isFinite(n) || n < 0) return;
    setPesos(centsToPesoString(suggestGrabPriceCents(variant.current.store, n)).replace(/\.00$/, ""));
    if (n !== markup) void act({ action: "setMarkup", pct: n }, "Markup remembered");
  }

  return (
    <div className={`space-y-3 rounded-3xl p-4 ${tone}`}>
      <div className="flex items-baseline justify-between">
        <span className="font-bold">{grab ? "Grab price" : "Store price"}</span>
        <span className="text-xl font-bold">{current !== null ? formatPHP(current) : "not set"}</span>
      </div>
      {grab && !variant.grabAvailable && <p className="text-sm">This option is set to “Not on Grab”; a Grab price is kept but not used.</p>}
      <div className="flex flex-wrap items-end gap-2">
        <Field label="New price (₱)">
          <input inputMode="decimal" value={pesos} onChange={(e) => setPesos(e.target.value)} placeholder={current !== null ? centsToPesoString(current) : "0"} className="h-12 w-32 rounded-2xl bg-card px-4 text-ink outline-none focus:ring-2 focus:ring-store" />
        </Field>
        <div className="flex rounded-full bg-card p-1">
          {(["now", "date"] as const).map((m) => (
            <button key={m} type="button" onClick={() => setMode(m)} className={`h-10 rounded-full px-4 text-sm font-semibold ${mode === m ? "bg-store text-white" : ""}`}>
              {m === "now" ? "From now" : "From a date"}
            </button>
          ))}
        </div>
        {mode === "date" && <input type="date" min={tomorrow} value={date} onChange={(e) => setDate(e.target.value)} className="h-12 w-44 rounded-2xl bg-card px-4 text-ink outline-none focus:ring-2 focus:ring-store" />}
        <button disabled={busy || !pesos.trim()} onClick={save} className={btnPrimary}>
          Save price
        </button>
      </div>
      {grab && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>Helper: Store price +</span>
          <input inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} className="h-10 w-16 rounded-xl bg-card px-2 text-center" />
          <span>%, rounded to ₱5</span>
          <button type="button" disabled={variant.current.store === null} onClick={suggest} className="press h-10 rounded-full bg-card px-4 font-semibold disabled:opacity-40">
            Suggest
          </button>
          <span className="text-xs opacity-75">Only fills the box — you decide and save.</span>
        </div>
      )}
    </div>
  );
}

function PriceHistory({ prices, busy, onCancel }: { prices: AdminPrice[]; busy: boolean; onCancel: (id: number) => void }) {
  if (!prices.length) return null;
  return (
    <details className="rounded-3xl bg-sunken p-4">
      <summary className="cursor-pointer font-semibold">Price history ({prices.length})</summary>
      <p className="mt-1 text-xs text-muted">Old prices are kept so past receipts and reports never change. Only prices that have not started yet can be cancelled.</p>
      <ul className="mt-2 divide-y divide-line text-sm">
        {prices.map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-2">
            <span className={`w-14 font-semibold ${p.channel === "grab" ? "text-grab-ink" : "text-store-ink"}`}>{p.channel === "grab" ? "Grab" : "Store"}</span>
            <span className="w-24 font-bold">{formatPHP(p.priceCents)}</span>
            <span className="flex-1 text-muted">
              {p.scheduled ? "starts " : "from "}
              {when.format(new Date(p.effectiveFrom))}
            </span>
            {p.scheduled && (
              <button disabled={busy} onClick={() => onCancel(p.id)} className="press rounded-full bg-card px-3 py-1.5 font-semibold text-danger">
                Cancel
              </button>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
