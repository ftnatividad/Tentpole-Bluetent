"use client";

import { useState } from "react";
import { yieldFractionToPercent } from "@/lib/admin";
import type { AdminCosting, AdminIngredient, StdUnit } from "@/server/admin/costing";
import { AdminHeader, Banner, btnPrimary, Field, inputCls, Sheet, Toggle, useAdminData } from "../ui";

const UNITS: StdUnit[] = ["g", "mL", "piece"];

/** Admin: generic ingredients and packaging (the level recipes use). Brand packs and purchases come in Phase 4. */
export function IngredientsAdmin() {
  const { data, error, setError, busy, saved, act } = useAdminData<AdminCosting>("/api/admin/costing", "costing");
  const [kind, setKind] = useState<"raw" | "packaging">("raw");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<AdminIngredient | "new" | null>(null);

  const list = (data?.ingredients ?? []).filter((i) => i.kind === kind && i.name.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="flex min-h-dvh flex-col">
      <AdminHeader title="Ingredients" />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-3 p-4 pt-0">
        <div className="flex flex-wrap gap-2">
          {(["raw", "packaging"] as const).map((k) => (
            <button key={k} onClick={() => setKind(k)} className={`press h-11 rounded-full px-5 font-semibold ${kind === k ? "bg-store-soft text-store-ink" : "bg-sunken"}`}>
              {k === "raw" ? "Ingredients" : "Packaging"}
            </button>
          ))}
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className={`${inputCls} h-11 w-auto min-w-40 flex-1`} />
          <button onClick={() => setEditing("new")} className={btnPrimary}>
            + New
          </button>
        </div>
        {!data && !error && <p className="text-muted">Loading…</p>}
        <ul className="divide-y divide-line rounded-4xl bg-card">
          {list.map((i) => (
            <li key={i.id}>
              <button onClick={() => setEditing(i)} className="flex w-full items-center gap-3 px-5 py-3 text-left active:bg-sunken">
                <span className="min-w-0 flex-1">
                  <span className={`block font-semibold ${i.active ? "" : "text-slate-400 line-through"}`}>{i.name}</span>
                  <span className="text-sm text-muted">
                    per {i.stdUnit}
                    {i.kind === "raw" && ` · edible yield ${i.edibleYieldPct === null ? "not set" : `${yieldFractionToPercent(i.edibleYieldPct)}%`}`}
                    {` · in ${i.usedIn} recipe line${i.usedIn === 1 ? "" : "s"}`}
                  </span>
                </span>
              </button>
            </li>
          ))}
          {data && list.length === 0 && <li className="p-5 text-muted">Nothing found.</li>}
        </ul>
        <p className="px-2 text-xs text-muted">
          Edible yield = the part you can use after peeling/trimming (e.g. mango 61%). Leave it blank if everything is used. Brand packs, pack sizes and
          purchase costs are entered in Phase 4.
        </p>
      </main>

      {editing && (
        <IngredientSheet
          key={editing === "new" ? "new" : editing.id}
          ing={editing === "new" ? null : editing}
          defaultKind={kind}
          busy={busy}
          onClose={() => setEditing(null)}
          onSave={async (body) => {
            if (await act({ action: "saveIngredient", ...body })) setEditing(null);
          }}
        />
      )}
      <Banner error={error} saved={saved} onClose={() => setError(null)} />
    </div>
  );
}

function IngredientSheet({
  ing,
  defaultKind,
  busy,
  onClose,
  onSave,
}: {
  ing: AdminIngredient | null;
  defaultKind: "raw" | "packaging";
  busy: boolean;
  onClose: () => void;
  onSave: (b: { id: string | null; name: string; kind: "raw" | "packaging"; stdUnit: StdUnit; yieldPct: string | null; active: boolean }) => void;
}) {
  const [name, setName] = useState(ing?.name ?? "");
  const [kind, setKind] = useState(ing?.kind ?? defaultKind);
  const [stdUnit, setUnit] = useState<StdUnit>(ing?.stdUnit ?? (defaultKind === "packaging" ? "piece" : "g"));
  const [yieldPct, setYield] = useState(ing ? yieldFractionToPercent(ing.edibleYieldPct) : "");
  const [active, setActive] = useState(ing?.active ?? true);
  const unitChanged = ing && ing.usedIn > 0 && stdUnit !== ing.stdUnit;

  return (
    <Sheet title={ing ? ing.name : "New ingredient"} onClose={onClose}>
      <div className="space-y-4">
        <Field label="Name (generic, e.g. Mayonnaise — not the brand)">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={inputCls} />
        </Field>
        <div className="flex flex-wrap gap-2">
          {(["raw", "packaging"] as const).map((k) => (
            <button key={k} type="button" onClick={() => setKind(k)} className={`press h-11 rounded-full px-5 font-semibold ${kind === k ? "bg-store text-white" : "bg-sunken"}`}>
              {k === "raw" ? "Ingredient" : "Packaging"}
            </button>
          ))}
        </div>
        <Field label="Measured in" hint="Recipes give amounts in this unit.">
          <div className="flex gap-2">
            {UNITS.map((u) => (
              <button key={u} type="button" onClick={() => setUnit(u)} className={`press h-11 min-w-16 rounded-full px-4 font-semibold ${stdUnit === u ? "bg-store text-white" : "bg-sunken"}`}>
                {u}
              </button>
            ))}
          </div>
        </Field>
        {unitChanged && (
          <p className="rounded-2xl bg-warn-soft p-3 text-sm">
            This ingredient is in {ing.usedIn} recipe lines measured in {ing.stdUnit}. Changing the unit does not convert those amounts — check them in Recipes.
          </p>
        )}
        {kind === "raw" && (
          <Field label="Edible yield %" hint="Blank = all of it is used. E.g. lettuce 66.06">
            <input inputMode="decimal" value={yieldPct} onChange={(e) => setYield(e.target.value)} className={`${inputCls} w-40`} />
          </Field>
        )}
        <Toggle checked={active} onChange={setActive} label={active ? "In use" : "No longer used"} />
        <button
          disabled={busy || !name.trim()}
          onClick={() => onSave({ id: ing?.id ?? null, name: name.trim(), kind, stdUnit, yieldPct: kind === "raw" ? yieldPct : null, active })}
          className={`${btnPrimary} w-full`}
        >
          {ing ? "Save" : "Create"}
        </button>
      </div>
    </Sheet>
  );
}
