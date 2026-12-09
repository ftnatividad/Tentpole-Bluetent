import "server-only";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { createsRecipeLoop, nextRecipeId, parseQty, uniqueSlug, yieldPercentToFraction } from "@/lib/admin";
import { db } from "@/server/db/client";
import { bomLine, ingredient, menuItem, sku, subRecipe, subRecipeLine, variant } from "@/server/db/schema";
import { HttpError } from "@/server/errors";

export type StdUnit = "g" | "mL" | "piece";

export interface AdminIngredient {
  id: string;
  name: string;
  kind: "raw" | "packaging";
  stdUnit: StdUnit;
  edibleYieldPct: string | null;
  active: boolean;
  skuCount: number;
  usedIn: number;
}
export interface AdminSubRecipe {
  id: string;
  name: string;
  yieldUnit: StdUnit;
  batchYield: string | null;
  active: boolean;
  lines: { ingredientId: string | null; childSubRecipeId: string | null; qty: string | null }[];
}
export interface AdminBomLine {
  ingredientId: string | null;
  subRecipeId: string | null;
  qtyPerServing: string | null;
  multiplier: number;
}
export interface AdminCosting {
  ingredients: AdminIngredient[];
  subRecipes: AdminSubRecipe[];
  /** Sellable options grouped for the recipe picker. */
  menu: { itemId: string; itemName: string; categoryId: string; active: boolean; variants: { productId: string; name: string; active: boolean }[] }[];
  /** variantId -> its recipe lines. */
  bom: Record<string, AdminBomLine[]>;
}

/** Recipe data the admin edits. Costs and margins come in Phase 4. */
export async function loadAdminCosting(): Promise<AdminCosting> {
  const [ings, skus, recipes, rLines, items, variants, bom] = await Promise.all([
    db.select().from(ingredient).orderBy(asc(ingredient.name)),
    db.select({ ingredientId: sku.ingredientId }).from(sku),
    db.select().from(subRecipe).orderBy(asc(subRecipe.id)),
    db.select().from(subRecipeLine).orderBy(asc(subRecipeLine.subRecipeId), asc(subRecipeLine.sortOrder), asc(subRecipeLine.id)),
    db.select().from(menuItem).orderBy(asc(menuItem.sortOrder)),
    db.select().from(variant).orderBy(asc(variant.sortOrder)),
    db.select().from(bomLine).orderBy(asc(bomLine.variantId), asc(bomLine.sortOrder), asc(bomLine.id)),
  ]);
  const count = <T>(xs: T[], f: (x: T) => string | null) => {
    const m = new Map<string, number>();
    for (const x of xs) {
      const k = f(x);
      if (k) m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  };
  const skuCount = count(skus, (s) => s.ingredientId);
  const usedInBom = count(bom, (b) => b.ingredientId);
  const usedInRecipes = count(rLines, (l) => l.ingredientId);
  const bomByVariant: Record<string, AdminBomLine[]> = {};
  for (const b of bom)
    (bomByVariant[b.variantId] ??= []).push({ ingredientId: b.ingredientId, subRecipeId: b.subRecipeId, qtyPerServing: b.qtyPerServing, multiplier: b.multiplier });
  return {
    ingredients: ings.map((i) => ({ ...i, skuCount: skuCount.get(i.id) ?? 0, usedIn: (usedInBom.get(i.id) ?? 0) + (usedInRecipes.get(i.id) ?? 0) })),
    subRecipes: recipes.map((r) => ({
      ...r,
      lines: rLines.filter((l) => l.subRecipeId === r.id).map((l) => ({ ingredientId: l.ingredientId, childSubRecipeId: l.childSubRecipeId, qty: l.qty })),
    })),
    menu: items.map((i) => ({
      itemId: i.id,
      itemName: i.name,
      categoryId: i.categoryId,
      active: i.active,
      variants: variants.filter((v) => v.menuItemId === i.id).map((v) => ({ productId: v.productId, name: v.displayName, active: v.active })),
    })),
    bom: bomByVariant,
  };
}

const unit = z.enum(["g", "mL", "piece"]);
const optText = z.union([z.string(), z.number()]).nullish();
const qtyField = optText.transform((v, ctx) => {
  try {
    return parseQty(v ?? null);
  } catch (e) {
    ctx.addIssue({ code: "custom", message: e instanceof Error ? e.message : "Invalid quantity" });
    return z.NEVER;
  }
});

export const costingActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("saveIngredient"),
    id: z.string().nullish(),
    name: z.string().trim().min(1).max(80),
    kind: z.enum(["raw", "packaging"]),
    stdUnit: unit,
    yieldPct: optText,
    active: z.boolean(),
  }),
  z.object({
    action: z.literal("saveSubRecipe"),
    id: z.string().nullish(),
    name: z.string().trim().min(1).max(80),
    yieldUnit: unit,
    batchYield: qtyField,
    active: z.boolean(),
  }),
  z.object({
    action: z.literal("setSubRecipeLines"),
    subRecipeId: z.string(),
    lines: z.array(z.object({ ingredientId: z.string().nullish(), childSubRecipeId: z.string().nullish(), qty: qtyField })).max(60),
  }),
  z.object({
    action: z.literal("setBom"),
    variantId: z.string(),
    lines: z
      .array(z.object({ ingredientId: z.string().nullish(), subRecipeId: z.string().nullish(), qty: qtyField, multiplier: z.number().int().min(1).max(20) }))
      .max(60),
  }),
]);
export type CostingAction = z.infer<typeof costingActionSchema>;

export async function runCostingAction(a: CostingAction): Promise<{ ok: true; id?: string }> {
  switch (a.action) {
    case "saveIngredient": {
      let edibleYieldPct: string | null;
      try {
        edibleYieldPct = yieldPercentToFraction(a.yieldPct);
      } catch (e) {
        throw new HttpError(422, e instanceof Error ? e.message : "Invalid yield");
      }
      const clash = await db.select({ id: ingredient.id }).from(ingredient).where(eq(ingredient.name, a.name));
      if (clash.some((c) => c.id !== a.id)) throw new HttpError(409, `There is already an ingredient called "${a.name}"`);
      const values = { name: a.name, kind: a.kind, stdUnit: a.stdUnit, edibleYieldPct, active: a.active };
      if (a.id) {
        const r = await db.update(ingredient).set(values).where(eq(ingredient.id, a.id)).returning();
        if (!r.length) throw new HttpError(404, "Ingredient not found");
        return { ok: true, id: a.id };
      }
      const id = uniqueSlug(a.name, (await db.select({ id: ingredient.id }).from(ingredient)).map((r) => r.id));
      await db.insert(ingredient).values({ id, ...values });
      return { ok: true, id };
    }
    case "saveSubRecipe": {
      const clash = await db.select({ id: subRecipe.id }).from(subRecipe).where(eq(subRecipe.name, a.name));
      if (clash.some((c) => c.id !== a.id)) throw new HttpError(409, `There is already a sub-recipe called "${a.name}"`);
      const values = { name: a.name, yieldUnit: a.yieldUnit, batchYield: a.batchYield, active: a.active };
      if (a.id) {
        const r = await db.update(subRecipe).set(values).where(eq(subRecipe.id, a.id)).returning();
        if (!r.length) throw new HttpError(404, "Sub-recipe not found");
        return { ok: true, id: a.id };
      }
      const id = nextRecipeId((await db.select({ id: subRecipe.id }).from(subRecipe)).map((r) => r.id));
      await db.insert(subRecipe).values({ id, ...values });
      return { ok: true, id };
    }
    case "setSubRecipeLines": {
      const lines = a.lines.map((l) => oneRef(l.ingredientId, l.childSubRecipeId));
      const children = lines.flatMap((l) => (l.second ? [l.second] : []));
      const others = await db.select().from(subRecipeLine);
      const uses = new Map<string, string[]>();
      for (const l of others) if (l.childSubRecipeId && l.subRecipeId !== a.subRecipeId) (uses.get(l.subRecipeId) ?? uses.set(l.subRecipeId, []).get(l.subRecipeId)!).push(l.childSubRecipeId);
      if (createsRecipeLoop(a.subRecipeId, children, uses)) throw new HttpError(422, "That would make the sub-recipe use itself (directly or through another sub-recipe).");
      await db.transaction(async (tx) => {
        await tx.delete(subRecipeLine).where(eq(subRecipeLine.subRecipeId, a.subRecipeId));
        if (lines.length)
          await tx.insert(subRecipeLine).values(
            lines.map((l, i) => ({ subRecipeId: a.subRecipeId, ingredientId: l.first, childSubRecipeId: l.second, qty: a.lines[i].qty, sortOrder: i + 1 })),
          );
      });
      return { ok: true };
    }
    case "setBom": {
      const [v] = await db.select().from(variant).where(eq(variant.productId, a.variantId));
      if (!v) throw new HttpError(404, "Menu option not found");
      const lines = a.lines.map((l) => oneRef(l.ingredientId, l.subRecipeId));
      await db.transaction(async (tx) => {
        await tx.delete(bomLine).where(eq(bomLine.variantId, a.variantId));
        if (lines.length)
          await tx.insert(bomLine).values(
            lines.map((l, i) => ({
              variantId: a.variantId,
              ingredientId: l.first,
              subRecipeId: l.second,
              qtyPerServing: a.lines[i].qty,
              multiplier: a.lines[i].multiplier,
              sortOrder: i + 1,
            })),
          );
      });
      return { ok: true };
    }
  }
}

/** A recipe line uses exactly one thing: an ingredient or a sub-recipe. */
function oneRef(first: string | null | undefined, second: string | null | undefined): { first: string | null; second: string | null } {
  const f = first || null, s = second || null;
  if ((f === null) === (s === null)) throw new HttpError(422, "Each recipe line needs exactly one ingredient or sub-recipe.");
  return { first: f, second: s };
}
