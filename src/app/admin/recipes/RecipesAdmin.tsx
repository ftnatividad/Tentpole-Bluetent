"use client";

import { useState } from "react";
import type { AdminCosting, AdminSubRecipe, StdUnit } from "@/server/admin/costing";
import { AdminHeader, Banner, btnPrimary, btnTonal, Field, inputCls, Toggle, useAdminData } from "../ui";

/** One editable line: "i:<ingredientId>" or "r:<subRecipeId>", quantity text, multiplier (menu recipes only). */
interface Line {
  ref: string;
  qty: string;
  multiplier: number;
}

type Act = (body: unknown, ok?: string) => Promise<{ id?: string } | null>;

/** "110.0000" -> "110", "0.5000" -> "0.5" (the database keeps 4 decimals). */
const tidy = (q: string | null) => (q === null ? "" : q.includes(".") ? q.replace(/\.?0+$/, "") : q);

/** Admin: what goes into each menu option (BOM) and into each sub-recipe. Quantities left blank show as "cost incomplete". */
export function RecipesAdmin() {
  const { data, error, setError, busy, saved, act } = useAdminData<AdminCosting>("/api/admin/costing", "costing");
  const [tab, setTab] = useState<"menu" | "sub">("menu");
  const [variantId, setVariantId] = useState<string | null>(null);
  const [recipeId, setRecipeId] = useState<string | null>(null);

  const missing = (lines: { qty: string | null }[]) => lines.filter((l) => l.qty === null).length;

  return (
    <div className="flex min-h-dvh flex-col">
      <AdminHeader title="Recipes" />
      {!data && !error && <p className="p-6 text-muted">Loading…</p>}
      {data && (
        <div className="flex-1 space-y-3 p-4 pt-0">
          <div className="flex gap-2">
            {(["menu", "sub"] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)} className={`press h-11 rounded-full px-5 font-semibold ${tab === t ? "bg-store-soft text-store-ink" : "bg-sunken"}`}>
                {t === "menu" ? "Menu items" : "Sub-recipes"}
              </button>
            ))}
          </div>

          <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            {/* Left: pick what to edit */}
            <section className="max-h-[calc(100dvh-10rem)] space-y-2 overflow-y-auto">
              {tab === "menu" &&
                data.menu
                  .filter((i) => i.active && i.variants.some((v) => v.active))
                  .map((i) => (
                    <div key={i.itemId} className="rounded-3xl bg-card p-3">
                      <div className="px-2 pb-1 font-bold">{i.itemName}</div>
                      <div className="flex flex-wrap gap-2">
                        {i.variants
                          .filter((v) => v.active)
                          .map((v) => {
                            const lines = data.bom[v.productId] ?? [];
                            const m = missing(lines.map((l) => ({ qty: l.qtyPerServing })));
                            return (
                              <button
                                key={v.productId}
                                onClick={() => setVariantId(v.productId)}
                                className={`press rounded-2xl px-3 py-2 text-left text-sm ${variantId === v.productId ? "bg-store text-white" : "bg-sunken"}`}
                              >
                                <span className="block font-semibold">{v.name}</span>
                                <span className={variantId === v.productId ? "opacity-80" : m || !lines.length ? "font-semibold text-warn" : "text-muted"}>
                                  {!lines.length ? "no recipe" : m ? `${m} missing qty` : `${lines.length} lines`}
                                </span>
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  ))}
              {tab === "sub" && (
                <>
                  <NewSubRecipe busy={busy} act={act} onCreated={setRecipeId} />
                  {data.subRecipes.map((r) => {
                    const m = missing(r.lines);
                    return (
                      <button
                        key={r.id}
                        onClick={() => setRecipeId(r.id)}
                        className={`press block w-full rounded-3xl px-4 py-3 text-left ${recipeId === r.id ? "bg-store text-white" : "bg-card"}`}
                      >
                        <span className={`block font-semibold ${r.active ? "" : "line-through opacity-60"}`}>{r.name}</span>
                        <span className={`text-sm ${recipeId === r.id ? "opacity-80" : m || !r.lines.length || r.batchYield === null ? "font-semibold text-warn" : "text-muted"}`}>
                          {r.id} · {!r.lines.length ? "no lines" : `${r.lines.length} lines`}
                          {m > 0 && ` · ${m} missing qty`}
                          {r.batchYield === null && " · batch yield not set"}
                        </span>
                      </button>
                    );
                  })}
                </>
              )}
            </section>

            {/* Right: editor */}
            <section>
              {tab === "menu" && !variantId && <p className="rounded-4xl bg-card p-6 text-muted">Pick a menu option to see and edit its recipe.</p>}
              {tab === "menu" && variantId && (
                <BomEditor key={variantId + JSON.stringify(data.bom[variantId] ?? [])} data={data} variantId={variantId} busy={busy} act={act} />
              )}
              {tab === "sub" && !recipeId && <p className="rounded-4xl bg-card p-6 text-muted">Pick a sub-recipe, or create a new one.</p>}
              {tab === "sub" && recipeId && data.subRecipes.find((r) => r.id === recipeId) && (
                <SubRecipeEditor
                  key={recipeId + JSON.stringify(data.subRecipes.find((r) => r.id === recipeId))}
                  data={data}
                  recipe={data.subRecipes.find((r) => r.id === recipeId)!}
                  busy={busy}
                  act={act}
                />
              )}
            </section>
          </div>
        </div>
      )}
      <Banner error={error} saved={saved} onClose={() => setError(null)} />
    </div>
  );
}

function variantName(data: AdminCosting, id: string): string {
  for (const i of data.menu) for (const v of i.variants) if (v.productId === id) return v.name;
  return id;
}

function BomEditor({ data, variantId, busy, act }: { data: AdminCosting; variantId: string; busy: boolean; act: Act }) {
  const toLines = (id: string): Line[] =>
    (data.bom[id] ?? []).map((l) => ({ ref: l.ingredientId ? `i:${l.ingredientId}` : `r:${l.subRecipeId}`, qty: tidy(l.qtyPerServing), multiplier: l.multiplier }));
  const [lines, setLines] = useState<Line[]>(() => toLines(variantId));
  const [copyFrom, setCopyFrom] = useState("");

  const save = () =>
    act(
      {
        action: "setBom",
        variantId,
        lines: lines.map((l) => ({
          ingredientId: l.ref.startsWith("i:") ? l.ref.slice(2) : null,
          subRecipeId: l.ref.startsWith("r:") ? l.ref.slice(2) : null,
          qty: l.qty.trim() || null,
          multiplier: l.multiplier,
        })),
      },
      "Recipe saved",
    );

  return (
    <div className="space-y-3 rounded-4xl bg-card p-5">
      <h2 className="text-2xl font-bold">{variantName(data, variantId)}</h2>
      <p className="text-sm text-muted">Amounts per one serving. “×” repeats a line (e.g. 3 patties on a Triple). Blank amount = cost incomplete.</p>
      <LinesEditor data={data} lines={lines} setLines={setLines} withMultiplier excludeRecipe={null} />
      <div className="flex flex-wrap items-center gap-2">
        <button disabled={busy || lines.some((l) => !l.ref)} onClick={save} className={btnPrimary}>
          Save recipe
        </button>
        <span className="flex-1" />
        <select value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)} className={`${inputCls} h-12 w-auto max-w-60`}>
          <option value="">Copy lines from…</option>
          {data.menu.flatMap((i) =>
            i.variants
              .filter((v) => v.productId !== variantId && (data.bom[v.productId]?.length ?? 0) > 0)
              .map((v) => (
                <option key={v.productId} value={v.productId}>
                  {v.name}
                </option>
              )),
          )}
        </select>
        <button disabled={!copyFrom} onClick={() => setLines(toLines(copyFrom))} className={btnTonal}>
          Copy
        </button>
      </div>
      {copyFrom && <p className="text-xs text-muted">Copy replaces the lines above; nothing is saved until you tap Save recipe.</p>}
    </div>
  );
}

function SubRecipeEditor({ data, recipe, busy, act }: { data: AdminCosting; recipe: AdminSubRecipe; busy: boolean; act: Act }) {
  const [name, setName] = useState(recipe.name);
  const [yieldUnit, setYieldUnit] = useState<StdUnit>(recipe.yieldUnit);
  const [batchYield, setBatchYield] = useState(tidy(recipe.batchYield));
  const [active, setActive] = useState(recipe.active);
  const [lines, setLines] = useState<Line[]>(
    recipe.lines.map((l) => ({ ref: l.ingredientId ? `i:${l.ingredientId}` : `r:${l.childSubRecipeId}`, qty: tidy(l.qty), multiplier: 1 })),
  );

  return (
    <div className="space-y-4 rounded-4xl bg-card p-5">
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <Field label={`Name (${recipe.id})`}>
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </Field>
        <Field label="One batch makes" hint="Total amount after cooking">
          <div className="flex gap-2">
            <input inputMode="decimal" value={batchYield} onChange={(e) => setBatchYield(e.target.value)} className={inputCls} />
            <select value={yieldUnit} onChange={(e) => setYieldUnit(e.target.value as StdUnit)} className={`${inputCls} w-24`}>
              <option value="g">g</option>
              <option value="mL">mL</option>
              <option value="piece">piece</option>
            </select>
          </div>
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Toggle checked={active} onChange={setActive} label={active ? "In use" : "No longer used"} />
        <span className="flex-1" />
        <button
          disabled={busy || !name.trim()}
          onClick={() => act({ action: "saveSubRecipe", id: recipe.id, name: name.trim(), yieldUnit, batchYield: batchYield.trim() || null, active }, "Sub-recipe saved")}
          className={btnTonal}
        >
          Save details
        </button>
      </div>
      <h3 className="pt-2 font-bold">Ingredients for one batch</h3>
      <LinesEditor data={data} lines={lines} setLines={setLines} withMultiplier={false} excludeRecipe={recipe.id} />
      <button
        disabled={busy || lines.some((l) => !l.ref)}
        onClick={() =>
          act(
            {
              action: "setSubRecipeLines",
              subRecipeId: recipe.id,
              lines: lines.map((l) => ({
                ingredientId: l.ref.startsWith("i:") ? l.ref.slice(2) : null,
                childSubRecipeId: l.ref.startsWith("r:") ? l.ref.slice(2) : null,
                qty: l.qty.trim() || null,
              })),
            },
            "Batch ingredients saved",
          )
        }
        className={btnPrimary}
      >
        Save batch ingredients
      </button>
    </div>
  );
}

function NewSubRecipe({ busy, act, onCreated }: { busy: boolean; act: Act; onCreated: (id: string) => void }) {
  const [name, setName] = useState("");
  return (
    <div className="flex gap-2 rounded-3xl bg-card p-3">
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New sub-recipe name" className={inputCls} />
      <button
        disabled={busy || !name.trim()}
        onClick={async () => {
          const r = await act({ action: "saveSubRecipe", id: null, name: name.trim(), yieldUnit: "g", batchYield: null, active: true }, "Sub-recipe created");
          if (r?.id) {
            setName("");
            onCreated(r.id);
          }
        }}
        className={btnPrimary}
      >
        Add
      </button>
    </div>
  );
}

function LinesEditor({
  data,
  lines,
  setLines,
  withMultiplier,
  excludeRecipe,
}: {
  data: AdminCosting;
  lines: Line[];
  setLines: (fn: (l: Line[]) => Line[]) => void;
  withMultiplier: boolean;
  excludeRecipe: string | null;
}) {
  const unitOf = (ref: string): string => {
    if (ref.startsWith("i:")) return data.ingredients.find((i) => i.id === ref.slice(2))?.stdUnit ?? "";
    if (ref.startsWith("r:")) return data.subRecipes.find((r) => r.id === ref.slice(2))?.yieldUnit ?? "";
    return "";
  };
  const set = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const ingredients = data.ingredients.filter((i) => i.kind === "raw");
  const packaging = data.ingredients.filter((i) => i.kind === "packaging");

  return (
    <div className="space-y-2">
      {lines.map((l, i) => (
        <div key={i} className={`flex flex-wrap items-center gap-2 rounded-3xl p-2 ${l.qty.trim() ? "bg-sunken" : "bg-warn-soft"}`}>
          <select value={l.ref} onChange={(e) => set(i, { ref: e.target.value })} className={`${inputCls} min-w-48 flex-1 bg-card`}>
            <option value="">Choose…</option>
            <optgroup label="Sub-recipes">
              {data.subRecipes
                .filter((r) => r.id !== excludeRecipe && (r.active || l.ref === `r:${r.id}`))
                .map((r) => (
                  <option key={r.id} value={`r:${r.id}`}>
                    {r.name}
                  </option>
                ))}
            </optgroup>
            <optgroup label="Ingredients">
              {ingredients
                .filter((x) => x.active || l.ref === `i:${x.id}`)
                .map((x) => (
                  <option key={x.id} value={`i:${x.id}`}>
                    {x.name}
                  </option>
                ))}
            </optgroup>
            <optgroup label="Packaging">
              {packaging
                .filter((x) => x.active || l.ref === `i:${x.id}`)
                .map((x) => (
                  <option key={x.id} value={`i:${x.id}`}>
                    {x.name}
                  </option>
                ))}
            </optgroup>
          </select>
          <span className="flex items-center gap-1">
            <input
              inputMode="decimal"
              value={l.qty}
              onChange={(e) => set(i, { qty: e.target.value })}
              placeholder="amount"
              aria-label="Amount"
              className="h-12 w-24 rounded-2xl bg-card px-3 text-right"
            />
            <span className="w-10 text-sm text-muted">{unitOf(l.ref)}</span>
          </span>
          {withMultiplier && (
            <span className="flex items-center gap-1">
              ×
              <input
                inputMode="numeric"
                value={l.multiplier}
                onChange={(e) => set(i, { multiplier: Math.max(1, Math.min(20, Number(e.target.value.replace(/\D/g, "")) || 1)) })}
                aria-label="Times"
                className="h-12 w-14 rounded-2xl bg-card px-2 text-center"
              />
            </span>
          )}
          <button onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label="Remove line" className="press h-10 w-10 rounded-full bg-card text-lg text-danger">
            ✕
          </button>
        </div>
      ))}
      {lines.length === 0 && <p className="rounded-3xl bg-warn-soft p-4 text-sm">No lines yet.</p>}
      <button onClick={() => setLines((ls) => [...ls, { ref: "", qty: "", multiplier: 1 }])} className={`${btnTonal} w-full`}>
        + Add line
      </button>
    </div>
  );
}
