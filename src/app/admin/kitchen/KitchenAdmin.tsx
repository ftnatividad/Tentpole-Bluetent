"use client";

import { useState } from "react";
import type { AdminKitchen } from "@/server/admin/kitchen";
import { AdminHeader, Banner, btnPrimary, btnTonal, inputCls, Sheet, Toggle, UpDown, useAdminData } from "../ui";

/** Admin: what the Kitchen screen counts for each food option (Patty, Bacon, Fries…). Drinks show by themselves. */
export function KitchenAdmin() {
  const { data, error, setError, busy, saved, act } = useAdminData<AdminKitchen>("/api/admin/kitchen", "kitchen");
  const [editing, setEditing] = useState<string | null>(null);
  const [compSheet, setCompSheet] = useState<AdminKitchen["components"][number] | "new" | null>(null);
  const active = data?.components.filter((c) => c.active) ?? [];
  const option = data?.options.find((o) => o.variantId === editing) ?? null;
  const categories = [...new Set(data?.options.map((o) => o.category) ?? [])];

  return (
    <div className="flex min-h-dvh flex-col">
      <AdminHeader title="Kitchen counts" />
      {!data && !error && <p className="p-6 text-muted">Loading…</p>}
      {data && (
        <main className="mx-auto w-full max-w-4xl space-y-4 p-4 pt-0">
          <section className="rounded-4xl bg-card p-5">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-lg font-bold">What the cook counts</h2>
              <button onClick={() => setCompSheet("new")} className={btnTonal}>
                + New
              </button>
            </div>
            <ul className="divide-y divide-line">
              {data.components.map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-2">
                  <button onClick={() => setCompSheet(c)} className="min-w-0 flex-1 text-left">
                    <span className={`font-semibold ${c.active ? "" : "text-slate-400 line-through"}`}>{c.name}</span>
                    <span className="ml-2 text-sm text-muted">in {c.usedBy} options</span>
                  </button>
                  <UpDown disabled={busy} onUp={() => act({ action: "moveComponent", id: c.id, dir: -1 }, "Order saved")} onDown={() => act({ action: "moveComponent", id: c.id, dir: 1 }, "Order saved")} />
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-muted">The Kitchen screen shows them in this order. Drinks always appear by themselves, one per drink.</p>
          </section>

          {categories.map((cat) => (
            <section key={cat} className="rounded-4xl bg-card p-5">
              <h2 className="mb-2 text-lg font-bold">{cat}</h2>
              <ul className="divide-y divide-line">
                {data.options
                  .filter((o) => o.category === cat)
                  .map((o) => {
                    const parts = data.components.filter((c) => o.counts[c.id]).map((c) => `${c.name} ${o.counts[c.id]}`);
                    return (
                      <li key={o.variantId}>
                        <button onClick={() => setEditing(o.variantId)} className="flex w-full items-center gap-3 py-2 text-left active:bg-sunken">
                          <span className="w-60 shrink-0 font-semibold">{o.name}</span>
                          <span className={`text-sm ${parts.length ? "text-muted" : "font-semibold text-warn"}`}>{parts.length ? parts.join(" · ") : "nothing for the cook"}</span>
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </section>
          ))}
        </main>
      )}

      {option && data && (
        <CountsSheet
          key={option.variantId + JSON.stringify(option.counts)}
          option={option}
          components={active}
          busy={busy}
          onClose={() => setEditing(null)}
          onSave={async (counts) => {
            if (await act({ action: "setCounts", variantId: option.variantId, counts }, "Counts saved")) setEditing(null);
          }}
        />
      )}
      {compSheet && (
        <ComponentSheet
          key={compSheet === "new" ? "new" : compSheet.id}
          comp={compSheet === "new" ? null : compSheet}
          busy={busy}
          onClose={() => setCompSheet(null)}
          onSave={async (b) => {
            if (await act({ action: "saveComponent", ...b }, "Saved")) setCompSheet(null);
          }}
        />
      )}
      <Banner error={error} saved={saved} onClose={() => setError(null)} />
    </div>
  );
}

function CountsSheet({
  option,
  components,
  busy,
  onClose,
  onSave,
}: {
  option: AdminKitchen["options"][number];
  components: AdminKitchen["components"];
  busy: boolean;
  onClose: () => void;
  onSave: (c: { componentId: string; qty: number }[]) => void;
}) {
  const [counts, setCounts] = useState<Record<string, number>>(option.counts);
  const set = (id: string, n: number) => setCounts((c) => ({ ...c, [id]: Math.max(0, Math.min(20, n)) }));
  return (
    <Sheet title={option.name} onClose={onClose}>
      <p className="mb-3 text-sm text-muted">How many of each the cook makes for ONE of this item.</p>
      <ul className="space-y-2">
        {components.map((c) => (
          <li key={c.id} className="flex items-center gap-3 rounded-3xl bg-sunken p-2 pl-4">
            <span className="flex-1 font-semibold">{c.name}</span>
            <button onClick={() => set(c.id, (counts[c.id] ?? 0) - 1)} className="press h-12 w-12 rounded-full bg-card text-2xl" aria-label={`Less ${c.name}`}>
              −
            </button>
            <span className="w-8 text-center text-2xl font-bold tabular-nums">{counts[c.id] ?? 0}</span>
            <button onClick={() => set(c.id, (counts[c.id] ?? 0) + 1)} className="press h-12 w-12 rounded-full bg-card text-2xl" aria-label={`More ${c.name}`}>
              +
            </button>
          </li>
        ))}
      </ul>
      <button
        disabled={busy}
        onClick={() => onSave(Object.entries(counts).filter(([id, q]) => q > 0 && components.some((c) => c.id === id)).map(([componentId, qty]) => ({ componentId, qty })))}
        className={`${btnPrimary} mt-4 w-full`}
      >
        Save
      </button>
    </Sheet>
  );
}

function ComponentSheet({
  comp,
  busy,
  onClose,
  onSave,
}: {
  comp: AdminKitchen["components"][number] | null;
  busy: boolean;
  onClose: () => void;
  onSave: (b: { id: string | null; name: string; active: boolean }) => void;
}) {
  const [name, setName] = useState(comp?.name ?? "");
  const [active, setActive] = useState(comp?.active ?? true);
  return (
    <Sheet title={comp ? comp.name : "New kitchen item"} onClose={onClose}>
      <div className="space-y-4">
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="e.g. Onion rings" className={inputCls} />
        <Toggle checked={active} onChange={setActive} label={active ? "Shown on the Kitchen screen" : "Hidden"} />
        <button disabled={busy || !name.trim()} onClick={() => onSave({ id: comp?.id ?? null, name: name.trim(), active })} className={`${btnPrimary} w-full`}>
          {comp ? "Save" : "Create"}
        </button>
      </div>
    </Sheet>
  );
}
