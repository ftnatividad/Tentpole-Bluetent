/**
 * Turns the /data CSVs + workbook sheets into rows to insert, plus a log of every change/skip.
 * Pure (no DB): used by both --dry-run (report only) and the real seed.
 */
import { manilaMidnightUtc } from "../../src/lib/business-date";
import { pesosToCents, pesosToCentsRounded } from "../../src/lib/money";
import { aliasNorm, cleanText, merchantKey, slugify } from "../../src/lib/import/normalize";
import { CATEGORIES, DEFAULT_SETTINGS, DISPLAY_NAMES, EXTRA_PRODUCTS, INGREDIENT_SYNONYMS, MENU } from "./menu-structure";
import type { MeasuredYield, Row } from "./readers";

export const PRICE_EFFECTIVE_DATE = "2026-09-20"; // menu reorganisation date (DECISIONS §6.8)

export interface LogEntry {
  source: string;
  rowRef: string | null;
  action: "created" | "changed" | "skipped" | "merged" | "flagged";
  message: string;
}

type StdUnit = "g" | "mL" | "piece";

export interface SeedPlan {
  categories: { id: string; name: string; sortOrder: number }[];
  menuItems: { id: string; name: string; categoryId: string; sortOrder: number; active: boolean }[];
  variants: {
    productId: string;
    menuItemId: string;
    optionLabel: string | null;
    displayName: string;
    sortOrder: number;
    active: boolean;
    grabAvailable: boolean;
  }[];
  prices: { variantId: string; channel: "store" | "grab"; priceCents: number; effectiveFrom: Date }[];
  aliases: { aliasNorm: string; aliasRaw: string; variantId: string; source: "mapping_csv" | "kyte_lines" }[];
  ingredients: { id: string; name: string; kind: "raw" | "packaging"; stdUnit: StdUnit; edibleYieldPct: string | null }[];
  skus: { id: string; ingredientId: string; name: string; brand: string | null; packQty: string | null }[];
  subRecipes: { id: string; name: string; yieldUnit: StdUnit; batchYield: string | null }[];
  subRecipeLines: { subRecipeId: string; ingredientId: string | null; childSubRecipeId: string | null; qty: string | null; sortOrder: number }[];
  bomLines: { variantId: string; ingredientId: string | null; subRecipeId: string | null; qtyPerServing: string | null; multiplier: number; sortOrder: number }[];
  merchants: { name: string; aliases: string[] }[];
  purchases: {
    legacyId: string;
    purchasedOn: string;
    merchantName: string | null;
    description: string;
    skuId: string | null;
    ingredientId: string | null;
    packCostCents: number;
    packs: string;
    totalCents: number;
    category: "business" | "household" | null;
    usedFor: string | null;
  }[];
  settings: Record<string, unknown>;
  log: LogEntry[];
  stats: Record<string, number | string>;
}

export interface SeedInputs {
  mapping: Row[];
  master: Row[];
  bom: Row[];
  subRecipes: Row[];
  subRecipeLines: Row[];
  purchases: Row[];
  historyLines: Row[];
  measuredYields: MeasuredYield[];
}

const UNITS: Record<string, StdUnit> = { g: "g", ml: "mL", piece: "piece", pc: "piece", pcs: "piece" };
function unit(s: string | undefined): StdUnit | null {
  return s ? (UNITS[s.trim().toLowerCase()] ?? null) : null;
}

function decimalOrNull(s: string | undefined): string | null {
  const t = cleanText(s);
  if (t == null || t.toLowerCase() === "n/a") return null;
  const n = Number(t);
  if (!Number.isFinite(n)) return null;
  // Strip float noise from the workbook (19.900000000000002 -> 19.9) at 6 decimals.
  return String(Math.round(n * 1e6) / 1e6);
}

export function buildSeedPlan(input: SeedInputs): SeedPlan {
  const log: LogEntry[] = [];
  const L = (source: string, rowRef: string | null, action: LogEntry["action"], message: string) =>
    log.push({ source, rowRef, action, message });

  // ---------- Menu ----------
  const mappingById = new Map(input.mapping.map((r) => [r["Product ID"].trim(), r]));
  const categories = CATEGORIES.map((c) => ({ ...c }));
  const menuItems: SeedPlan["menuItems"] = [];
  const variants: SeedPlan["variants"] = [];
  const prices: SeedPlan["prices"] = [];
  const effectiveFrom = manilaMidnightUtc(PRICE_EFFECTIVE_DATE);
  const seenIds = new Set<string>();
  const extraById = new Map(EXTRA_PRODUCTS.map((e) => [e.productId, e]));
  for (const id of extraById.keys()) if (mappingById.has(id)) throw new Error(`${id} is in both EXTRA_PRODUCTS and product_mapping_and_prices.csv`);

  MENU.forEach((mi, miIdx) => {
    menuItems.push({ id: mi.id, name: mi.name, categoryId: mi.category, sortOrder: miIdx + 1, active: mi.active });
    mi.variants.forEach((v, vIdx) => {
      const extra = extraById.get(v.productId);
      if (extra) {
        seenIds.add(v.productId);
        variants.push({
          productId: v.productId,
          menuItemId: mi.id,
          optionLabel: v.option,
          displayName: extra.displayName,
          sortOrder: vIdx + 1,
          active: mi.active,
          grabAvailable: mi.active && extra.grabPesos != null,
        });
        prices.push({ variantId: v.productId, channel: "store", priceCents: pesosToCents(String(extra.storePesos)), effectiveFrom });
        if (extra.grabPesos != null) prices.push({ variantId: v.productId, channel: "grab", priceCents: pesosToCents(String(extra.grabPesos)), effectiveFrom });
        else L("menu-structure.ts", v.productId, "flagged", `${extra.displayName} has no Grab price yet: Store-only, hidden in Grab mode`);
        return;
      }
      const row = mappingById.get(v.productId);
      if (!row) throw new Error(`menu-structure lists ${v.productId} but product_mapping_and_prices.csv has no such ID`);
      seenIds.add(v.productId);
      const csvActive = row["Active"].trim() === "Active";
      if (csvActive !== mi.active) throw new Error(`${v.productId}: Active flag in CSV (${row["Active"]}) does not match menu-structure`);
      const store = cleanText(row["Store Price"]);
      const grab = cleanText(row["Grab Price"]);
      const grabPriced = grab != null && grab.toLowerCase() !== "n/a";
      variants.push({
        productId: v.productId,
        menuItemId: mi.id,
        optionLabel: v.option,
        displayName: DISPLAY_NAMES[v.productId] ?? row["Standard Product"].trim(),
        sortOrder: vIdx + 1,
        active: mi.active,
        grabAvailable: mi.active && grabPriced,
      });
      if (store) prices.push({ variantId: v.productId, channel: "store", priceCents: pesosToCents(store), effectiveFrom });
      if (grabPriced) prices.push({ variantId: v.productId, channel: "grab", priceCents: pesosToCents(grab!), effectiveFrom });
      if (mi.active && !grabPriced) L("product_mapping_and_prices.csv", v.productId, "flagged", `${row["Standard Product"]} has no Grab price: Store-only, hidden in Grab mode`);
      if (mi.active && !store) L("product_mapping_and_prices.csv", v.productId, "flagged", "Active item has no Store price");
    });
  });
  for (const id of mappingById.keys()) if (!seenIds.has(id)) throw new Error(`product_mapping_and_prices.csv has ${id} which menu-structure does not place`);

  // ---------- Aliases ----------
  const aliases: SeedPlan["aliases"] = [];
  const aliasTarget = new Map<string, string>();
  const addAlias = (raw: string, variantId: string, source: "mapping_csv" | "kyte_lines", ref: string) => {
    const key = aliasNorm(raw);
    if (!key) return;
    const existing = aliasTarget.get(key);
    if (existing === undefined) {
      aliasTarget.set(key, variantId);
      aliases.push({ aliasNorm: key, aliasRaw: raw.trim(), variantId, source });
    } else if (existing !== variantId) {
      L(source, ref, "skipped", `Alias "${raw}" points to ${variantId} but already maps to ${existing}; kept ${existing}`);
    }
  };
  for (const r of input.mapping) {
    addAlias(r["Kyte Item"], r["Product ID"].trim(), "mapping_csv", r["Product ID"]);
    addAlias(r["Standard Product"], r["Product ID"].trim(), "mapping_csv", r["Product ID"]);
  }
  let unmappedLines = 0;
  const unmappedNames = new Map<string, number>();
  for (const r of input.historyLines) {
    const id = cleanText(r["Product ID"]);
    if (!id) {
      unmappedLines++;
      const k = r["Kyte Item"].trim();
      unmappedNames.set(k, (unmappedNames.get(k) ?? 0) + 1);
      continue;
    }
    if (!mappingById.has(id)) {
      L("history_order_lines_kyte.csv", r["Number"], "flagged", `Unknown Product ID ${id}`);
      continue;
    }
    addAlias(r["Kyte Item"], id, "kyte_lines", r["Number"]);
    if (r["Clean Item"]) addAlias(r["Clean Item"], id, "kyte_lines", r["Number"]);
  }
  for (const [name, n] of [...unmappedNames.entries()].sort((a, b) => b[1] - a[1]))
    L("history_order_lines_kyte.csv", null, "flagged", `Unmapped Kyte item "${name}" on ${n} line(s): map later via product_alias (Phase 5)`);

  // ---------- Ingredients, SKUs, sub-recipes (product master) ----------
  const ingredients = new Map<string, SeedPlan["ingredients"][number]>();
  const skus: SeedPlan["skus"] = [];
  const subRecipes: SeedPlan["subRecipes"] = [];
  const yieldsSeen = new Map<string, Set<string>>();
  let nextIng = 1 + Math.max(0, ...input.master.map((r) => /^ING-(\d+)$/.exec(r["Item ID"]?.trim() ?? "")?.[1]).filter(Boolean).map(Number));

  const ensureIngredient = (name: string, kind: "raw" | "packaging", stdUnit: StdUnit | null, ref: string): string => {
    const id = slugify(name);
    const existing = ingredients.get(id);
    if (existing) {
      if (stdUnit && existing.stdUnit !== stdUnit) L("product_master.csv", ref, "flagged", `${name}: unit ${stdUnit} differs from ${existing.stdUnit} used by another SKU; kept ${existing.stdUnit}`);
      return id;
    }
    if (!stdUnit) {
      L("product_master.csv", ref, "flagged", `${name}: no standard unit; defaulted to g`);
      stdUnit = "g";
    }
    ingredients.set(id, { id, name, kind, stdUnit, edibleYieldPct: null });
    return id;
  };

  // First pass: rows with units so generic rows without units can inherit.
  const masterRows = [...input.master].sort((a, b) => Number(!unit(a["Standard Unit"])) - Number(!unit(b["Standard Unit"])));
  for (const r of masterRows) {
    const itemId = cleanText(r["Item ID"]);
    const generic = cleanText(r["Ingredient"]);
    const itemName = cleanText(r["Item Name"]);
    const cat = cleanText(r["Category"]);
    const ref = itemId ?? generic ?? "?";
    if (!generic) {
      L("product_master.csv", ref, "skipped", "Row has no Ingredient name");
      continue;
    }
    const u = unit(r["Standard Unit"]);
    const isRecipe = itemId?.startsWith("RCP-") || cat === "Recipe";
    const isPackaging = itemId?.startsWith("PKG-") || cat === "Packaging";
    if (!cat && itemId) L("product_master.csv", itemId, "changed", `Blank Category set to ${isRecipe ? "Recipe" : isPackaging ? "Packaging" : "Raw Ingredient"} from ID prefix`);

    if (isRecipe) {
      if (!itemId) continue;
      subRecipes.push({ id: itemId, name: generic, yieldUnit: u ?? "g", batchYield: null });
      continue;
    }
    const ingId = ensureIngredient(generic, isPackaging ? "packaging" : "raw", u, ref);
    const y = decimalOrNull(r["Edible Yield%"]);
    if (y) {
      if (!yieldsSeen.has(ingId)) yieldsSeen.set(ingId, new Set());
      yieldsSeen.get(ingId)!.add(y);
    }
    let skuId = itemId;
    if (!skuId) {
      const brand = cleanText(r["Brand"]);
      if (!itemName && !brand) {
        L("product_master.csv", generic, "created", `Generic ingredient "${generic}" with no Item ID or brand: created ingredient only (no SKU)`);
        continue;
      }
      skuId = `ING-${String(nextIng++).padStart(3, "0")}`;
      L("product_master.csv", generic, "created", `Row "${itemName ?? `${generic} (${brand})`}" had no Item ID: assigned ${skuId}`);
    }
    const name = itemName ?? (isPackaging ? generic : `${generic}${cleanText(r["Brand"]) ? ` (${cleanText(r["Brand"])})` : ""}`);
    skus.push({ id: skuId, ingredientId: ingId, name, brand: cleanText(r["Brand"]), packQty: decimalOrNull(r["Qty per Package"]) });
  }

  for (const [ingId, ys] of yieldsSeen) {
    const ing = ingredients.get(ingId)!;
    if (ys.size > 1) L("product_master.csv", ing.name, "flagged", `Conflicting edible yields ${[...ys].join(", ")}; left blank`);
    else ing.edibleYieldPct = [...ys][0];
  }
  for (const m of input.measuredYields) {
    const ing = ingredients.get(slugify(m.ingredient));
    if (!ing) {
      L("Bio_Waste&Edible_Yield", m.ingredient, "skipped", `Measured yield for unknown ingredient "${m.ingredient}"`);
      continue;
    }
    const value = String(Math.round(m.yieldPct * 10000) / 10000);
    L("Bio_Waste&Edible_Yield", m.ingredient, ing.edibleYieldPct ? "changed" : "created", `Edible yield ${ing.edibleYieldPct ?? "blank"} -> ${value} (${m.basis})`);
    ing.edibleYieldPct = value;
  }

  // ---------- Sub-recipe structure ----------
  const subByName = new Map(subRecipes.map((s) => [s.name.toLowerCase(), s]));
  for (const r of input.subRecipes) {
    const id = r["SubRecipe ID"].trim();
    const existing = subRecipes.find((s) => s.id === id);
    if (!existing) {
      subRecipes.push({ id, name: r["SubRecipe Name"].trim(), yieldUnit: unit(r["Std Unit"]) ?? "g", batchYield: decimalOrNull(r["Batch Yield"]) });
      L("subrecipes.csv", id, "created", "Sub-recipe not in product master; created from subrecipes.csv");
    } else {
      existing.batchYield = decimalOrNull(r["Batch Yield"]);
      if (existing.name !== r["SubRecipe Name"].trim()) L("subrecipes.csv", id, "flagged", `Name differs from product master ("${existing.name}" vs "${r["SubRecipe Name"]}")`);
    }
    if (!decimalOrNull(r["Batch Yield"])) L("subrecipes.csv", id, "flagged", `${r["SubRecipe Name"]}: batch yield blank (cost incomplete)`);
  }
  subByName.clear();
  for (const s of subRecipes) subByName.set(s.name.toLowerCase(), s);

  const resolveIngredient = (name: string, source: string, ref: string, fallbackUnit: StdUnit | null, kind: "raw" | "packaging"): string => {
    const syn = INGREDIENT_SYNONYMS[name.toLowerCase()];
    if (syn) {
      const id = slugify(syn);
      if (ingredients.has(id)) {
        return id;
      }
    }
    const id = slugify(name);
    if (ingredients.has(id)) return id;
    L(source, ref, "created", `Component "${name}" not in product master: created ingredient (${kind}, ${fallbackUnit ?? "g"})`);
    ingredients.set(id, { id, name, kind, stdUnit: fallbackUnit ?? "g", edibleYieldPct: null });
    return id;
  };
  const synonymsUsed = new Set<string>();

  const subRecipeLines: SeedPlan["subRecipeLines"] = [];
  const recipeLineCount = new Map<string, number>();
  input.subRecipeLines.forEach((r) => {
    const rid = cleanText(r["SubRecipe ID"]);
    const ingName = cleanText(r["Ingredient"]);
    if (!rid || !ingName) return;
    const n = (recipeLineCount.get(rid) ?? 0) + 1;
    recipeLineCount.set(rid, n);
    const child = subByName.get(ingName.toLowerCase());
    if (INGREDIENT_SYNONYMS[ingName.toLowerCase()]) synonymsUsed.add(ingName);
    subRecipeLines.push({
      subRecipeId: rid,
      ingredientId: child ? null : resolveIngredient(ingName, "subrecipe_lines.csv", rid, unit(r["Std Unit"]), "raw"),
      childSubRecipeId: child ? child.id : null,
      qty: decimalOrNull(r["Batch Qty"]),
      sortOrder: n,
    });
  });
  for (const s of subRecipes) if (!recipeLineCount.has(s.id)) L("subrecipe_lines.csv", s.id, "flagged", `${s.name} has no recipe lines (cost incomplete)`);

  // ---------- BOM ----------
  const bomLines: SeedPlan["bomLines"] = [];
  const bomCount = new Map<string, number>();
  for (const r of input.bom) {
    const vid = r["Product ID"].trim();
    if (!mappingById.has(vid)) {
      L("menu_bom.csv", vid, "skipped", "BOM line for unknown Product ID");
      continue;
    }
    const n = (bomCount.get(vid) ?? 0) + 1;
    bomCount.set(vid, n);
    const type = r["Component Type"].trim();
    const name = r["Component Name"].trim();
    const qty = decimalOrNull(r["Qty per Serving"]);
    const mult = Number(cleanText(r["Qty Multiplier"]) ?? "1");
    if (!Number.isInteger(mult) || mult < 1) throw new Error(`menu_bom.csv ${vid} ${name}: bad multiplier ${r["Qty Multiplier"]}`);
    let ingredientId: string | null = null;
    let subRecipeId: string | null = null;
    if (type === "Sub-Recipe") {
      const s = subByName.get(name.toLowerCase());
      if (!s) throw new Error(`menu_bom.csv ${vid}: unknown sub-recipe "${name}"`);
      subRecipeId = s.id;
    } else {
      if (INGREDIENT_SYNONYMS[name.toLowerCase()]) synonymsUsed.add(name);
      ingredientId = resolveIngredient(name, "menu_bom.csv", vid, unit(r["Std Unit"]), type === "Packaging" ? "packaging" : "raw");
    }
    if (qty == null) L("menu_bom.csv", vid, "flagged", `${r["Standard Product"]}: "${name}" has no quantity (cost incomplete)`);
    bomLines.push({ variantId: vid, ingredientId, subRecipeId, qtyPerServing: qty, multiplier: mult, sortOrder: n });
  }
  for (const s of synonymsUsed) L("menu-structure.ts", s, "merged", `Component name "${s}" matched to master ingredient "${INGREDIENT_SYNONYMS[s.toLowerCase()]}"`);
  for (const v of variants) if (v.active && !bomCount.has(v.productId)) L("menu_bom.csv", v.productId, "flagged", `${v.displayName} has no BOM lines`);

  // ---------- Purchases ----------
  const merchantGroups = new Map<string, Map<string, number>>();
  const purchases: SeedPlan["purchases"] = [];
  const skuByName = new Map(skus.map((s) => [s.name.toLowerCase(), s]));
  let blankRows = 0;
  let matchedSku = 0;
  let matchedIngredient = 0;
  let roundedRows = 0;
  for (const r of input.purchases) {
    const legacyId = cleanText(r["Transaction ID"]);
    if (!legacyId) {
      blankRows++;
      continue;
    }
    const date = cleanText(r["Date"]);
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      L("purchases.csv", legacyId, "skipped", `Missing/invalid date "${r["Date"]}"`);
      continue;
    }
    const merchantRaw = cleanText(r["Merchant"]);
    if (merchantRaw) {
      const key = merchantKey(merchantRaw);
      if (!merchantGroups.has(key)) merchantGroups.set(key, new Map());
      const g = merchantGroups.get(key)!;
      g.set(merchantRaw, (g.get(merchantRaw) ?? 0) + 1);
    }
    const packCost = cleanText(r["Cost per Pack"]);
    const packs = decimalOrNull(r["Packs Purchased"]);
    const total = cleanText(r["Total"]);
    if (!packCost || !packs || !total || Number(packs) <= 0) {
      L("purchases.csv", legacyId, "skipped", `Missing cost/packs/total (cost=${packCost}, packs=${packs}, total=${total})`);
      continue;
    }
    const pc = pesosToCentsRounded(packCost);
    const tc = pesosToCentsRounded(total);
    // Excel float noise (383.03999999999996) is not a real change; half-centavo values (287.925) are.
    const realRounding = (raw: string, cents: number) => Math.abs(Number(raw) * 100 - cents) > 1e-6;
    if ((pc.rounded && realRounding(packCost, pc.cents)) || (tc.rounded && realRounding(total, tc.cents))) {
      roundedRows++;
      L("purchases.csv", legacyId, "changed", `Rounded to centavos: pack cost ${packCost} -> ${pc.cents / 100}, total ${total} -> ${tc.cents / 100}`);
    }
    const expected = Math.round(pc.cents * Number(packs));
    if (Math.abs(expected - tc.cents) > 1) L("purchases.csv", legacyId, "flagged", `Total ${total} != pack cost ${packCost} × packs ${packs}`);

    const itemName = cleanText(r["Purchasable Item"]);
    const sku = itemName ? skuByName.get(itemName.toLowerCase()) : undefined;
    let ingredientId: string | null = sku?.ingredientId ?? null;
    if (sku) matchedSku++;
    else {
      // The workbook helper column "Ingredinet(h)" is unreliable (a lookup default fills "Corriander" on
      // unrelated household rows), so it is ignored. Match on the description instead.
      const desc = cleanText(r["Purchase Description"]);
      const ing = desc ? ingredients.get(slugify(INGREDIENT_SYNONYMS[desc.toLowerCase()] ?? desc)) : undefined;
      if (ing) {
        ingredientId = ing.id;
        matchedIngredient++;
      }
    }
    const cat = cleanText(r["Category"])?.toLowerCase();
    purchases.push({
      legacyId,
      purchasedOn: date,
      merchantName: merchantRaw,
      description: cleanText(r["Purchase Description"]) ?? itemName ?? "(no description)",
      skuId: sku?.id ?? null,
      ingredientId,
      packCostCents: pc.cents,
      packs,
      totalCents: tc.cents,
      category: cat === "business" ? "business" : cat === "household" ? "household" : null,
      usedFor: cleanText(r["Used For"]),
    });
  }
  if (blankRows) L("purchases.csv", null, "skipped", `${blankRows} blank rows (no Transaction ID; only workbook helper columns filled)`);
  L("purchases.csv", null, "skipped", 'Helper columns ending "(h)" ignored (e.g. "Ingredinet(h)" says "Corriander" on household rows); items matched by Purchasable Item / Purchase Description instead');

  const merchants: SeedPlan["merchants"] = [];
  const merchantCanonical = new Map<string, string>();
  for (const g of merchantGroups.values()) {
    const spellings = [...g.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const canonical = spellings[0][0];
    merchants.push({ name: canonical, aliases: spellings.map(([s]) => s) });
    for (const [s] of spellings) merchantCanonical.set(s, canonical);
    if (spellings.length > 1) L("purchases.csv", canonical, "merged", `Merchant spellings merged: ${spellings.map(([s, n]) => `"${s}" (${n})`).join(", ")}`);
  }
  for (const p of purchases) if (p.merchantName) p.merchantName = merchantCanonical.get(p.merchantName) ?? p.merchantName;

  const uncategorised = purchases.filter((p) => !p.category).length;
  if (uncategorised) L("purchases.csv", null, "flagged", `${uncategorised} purchases have no Business/Household category: shown as "needs review", excluded from profit`);

  return {
    categories,
    menuItems,
    variants,
    prices,
    aliases,
    ingredients: [...ingredients.values()],
    skus,
    subRecipes,
    subRecipeLines,
    bomLines,
    merchants: merchants.sort((a, b) => a.name.localeCompare(b.name)),
    purchases,
    settings: { ...DEFAULT_SETTINGS },
    log,
    stats: {
      variants: variants.length,
      activeVariants: variants.filter((v) => v.active).length,
      storePrices: prices.filter((p) => p.channel === "store").length,
      grabPrices: prices.filter((p) => p.channel === "grab").length,
      aliases: aliases.length,
      unmappedHistoryLines: unmappedLines,
      ingredients: ingredients.size,
      skus: skus.length,
      subRecipes: subRecipes.length,
      subRecipeLines: subRecipeLines.length,
      bomLines: bomLines.length,
      bomLinesMissingQty: bomLines.filter((b) => b.qtyPerServing == null).length,
      purchases: purchases.length,
      purchasesBlankRowsSkipped: blankRows,
      purchasesMatchedSku: matchedSku,
      purchasesMatchedIngredientOnly: matchedIngredient,
      purchasesUnmatched: purchases.length - matchedSku - matchedIngredient,
      purchasesRounded: roundedRows,
      purchasesUncategorised: uncategorised,
      merchants: merchants.length,
    },
  };
}
