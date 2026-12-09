/**
 * Writes a SeedPlan to the database in one transaction.
 * The seed is an initial load: it never overwrites existing rows (admin edits win), so it is safe to re-run.
 * BOM / recipe lines are only inserted for variants / recipes that have none yet.
 */
import { eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as s from "../../src/server/db/schema";
import { hashPasscode } from "../../src/server/auth/passcode";
import type { SeedPlan } from "./build";

type Db = PostgresJsDatabase<typeof s>;

export async function writePlan(db: Db, plan: SeedPlan, runId: string): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  const count = (k: string, n: number) => (counts[k] = (counts[k] ?? 0) + n);

  await db.transaction(async (tx) => {
    count("category", (await tx.insert(s.category).values(plan.categories).onConflictDoNothing().returning()).length);
    count("menu_item", (await tx.insert(s.menuItem).values(plan.menuItems).onConflictDoNothing().returning()).length);
    count("variant", (await tx.insert(s.variant).values(plan.variants).onConflictDoNothing().returning()).length);
    count("variant_price", (await tx.insert(s.variantPrice).values(plan.prices).onConflictDoNothing().returning()).length);
    for (const chunk of chunks(plan.aliases, 200))
      count("product_alias", (await tx.insert(s.productAlias).values(chunk).onConflictDoNothing().returning()).length);

    count("ingredient", (await tx.insert(s.ingredient).values(plan.ingredients).onConflictDoNothing().returning()).length);
    count("sku", (await tx.insert(s.sku).values(plan.skus).onConflictDoNothing().returning()).length);
    count("sub_recipe", (await tx.insert(s.subRecipe).values(plan.subRecipes).onConflictDoNothing().returning()).length);

    const recipesWithLines = new Set((await tx.selectDistinct({ id: s.subRecipeLine.subRecipeId }).from(s.subRecipeLine)).map((r) => r.id));
    const newRecipeLines = plan.subRecipeLines.filter((l) => !recipesWithLines.has(l.subRecipeId));
    if (newRecipeLines.length) count("sub_recipe_line", (await tx.insert(s.subRecipeLine).values(newRecipeLines).returning()).length);

    const variantsWithBom = new Set((await tx.selectDistinct({ id: s.bomLine.variantId }).from(s.bomLine)).map((r) => r.id));
    const newBom = plan.bomLines.filter((l) => !variantsWithBom.has(l.variantId));
    for (const chunk of chunks(newBom, 200)) count("bom_line", (await tx.insert(s.bomLine).values(chunk).returning()).length);

    // Merchants + aliases
    const merchantIds = new Map<string, number>();
    for (const m of plan.merchants) {
      await tx.insert(s.merchant).values({ name: m.name }).onConflictDoNothing();
      const [row] = await tx.select().from(s.merchant).where(eq(s.merchant.name, m.name));
      merchantIds.set(m.name, row.id);
      for (const a of m.aliases)
        await tx.insert(s.merchantAlias).values({ aliasNorm: a.toLowerCase().replace(/[^a-z0-9]/g, ""), merchantId: row.id }).onConflictDoNothing();
    }
    count("merchant", merchantIds.size);

    const purchaseRows = plan.purchases.map((p) => ({
      legacyId: p.legacyId,
      purchasedOn: p.purchasedOn,
      merchantId: p.merchantName ? (merchantIds.get(p.merchantName) ?? null) : null,
      description: p.description,
      skuId: p.skuId,
      ingredientId: p.ingredientId,
      packCostCents: p.packCostCents,
      packs: p.packs,
      totalCents: p.totalCents,
      category: p.category,
      usedFor: p.usedFor,
      source: "legacy_import" as const,
    }));
    for (const chunk of chunks(purchaseRows, 200))
      count("purchase", (await tx.insert(s.purchase).values(chunk).onConflictDoNothing({ target: s.purchase.legacyId }).returning()).length);

    // Settings (never overwrite existing values)
    for (const [key, value] of Object.entries(plan.settings))
      count("setting", (await tx.insert(s.setting).values({ key, value }).onConflictDoNothing().returning()).length);
    for (const role of ["staff", "admin"] as const) {
      const env = role === "staff" ? process.env.STAFF_PASSCODE : process.env.ADMIN_PASSCODE;
      if (!env) continue;
      const inserted = await tx
        .insert(s.setting)
        .values({ key: `passcode.${role}`, value: await hashPasscode(env) })
        .onConflictDoNothing()
        .returning();
      count("setting", inserted.length);
    }

    // Import log (only on runs that inserted something, to keep re-runs quiet)
    const inserted = Object.values(counts).reduce((a, b) => a + b, 0);
    if (inserted > 0)
      for (const chunk of chunks(plan.log, 200))
        await tx.insert(s.importLog).values(chunk.map((e) => ({ runId, source: e.source, rowRef: e.rowRef, action: e.action, message: e.message })));

    await tx.execute(sql`select 1`);
  });
  return counts;
}

function chunks<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}
