import "server-only";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { uniqueSlug } from "@/lib/admin";
import { db } from "@/server/db/client";
import { category, kitchenComponent, menuItem, variant, variantKitchenComponent } from "@/server/db/schema";
import { HttpError } from "@/server/errors";

export interface AdminKitchen {
  components: { id: string; name: string; sortOrder: number; active: boolean; usedBy: number }[];
  /** Food options only; drinks always show on the Kitchen screen by themselves. */
  options: { variantId: string; name: string; category: string; counts: Record<string, number> }[];
}

export async function loadAdminKitchen(): Promise<AdminKitchen> {
  const [comps, map, vars] = await Promise.all([
    db.select().from(kitchenComponent).orderBy(asc(kitchenComponent.sortOrder)),
    db.select().from(variantKitchenComponent),
    db
      .select({ id: variant.productId, name: variant.displayName, cat: category.name, catId: category.id, catSort: category.sortOrder, itemSort: menuItem.sortOrder, sort: variant.sortOrder })
      .from(variant)
      .innerJoin(menuItem, eq(menuItem.id, variant.menuItemId))
      .innerJoin(category, eq(category.id, menuItem.categoryId))
      .where(eq(variant.active, true))
      .orderBy(asc(category.sortOrder), asc(menuItem.sortOrder), asc(variant.sortOrder)),
  ]);
  const counts = new Map<string, Record<string, number>>();
  for (const m of map) counts.set(m.variantId, { ...(counts.get(m.variantId) ?? {}), [m.componentId]: m.qty });
  return {
    components: comps.map((c) => ({ ...c, usedBy: map.filter((m) => m.componentId === c.id).length })),
    options: vars.filter((v) => v.catId !== "beverages").map((v) => ({ variantId: v.id, name: v.name, category: v.cat, counts: counts.get(v.id) ?? {} })),
  };
}

export const kitchenAdminSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("saveComponent"), id: z.string().nullable(), name: z.string().trim().min(1).max(40), active: z.boolean() }),
  z.object({ action: z.literal("moveComponent"), id: z.string(), dir: z.union([z.literal(-1), z.literal(1)]) }),
  z.object({
    action: z.literal("setCounts"),
    variantId: z.string().min(1).max(20),
    counts: z.array(z.object({ componentId: z.string(), qty: z.number().int().min(1).max(20) })).max(20),
  }),
]);

export async function runKitchenAdmin(a: z.infer<typeof kitchenAdminSchema>) {
  if (a.action === "saveComponent") {
    const all = await db.select().from(kitchenComponent);
    if (all.some((c) => c.id !== a.id && c.name.toLowerCase() === a.name.toLowerCase())) throw new HttpError(409, `“${a.name}” already exists.`);
    if (a.id) {
      await db.update(kitchenComponent).set({ name: a.name, active: a.active }).where(eq(kitchenComponent.id, a.id));
      return { id: a.id };
    }
    const id = uniqueSlug(a.name, all.map((c) => c.id)).replace(/-/g, "_");
    await db.insert(kitchenComponent).values({ id, name: a.name, active: a.active, sortOrder: Math.max(0, ...all.map((c) => c.sortOrder)) + 1 });
    return { id };
  }
  if (a.action === "moveComponent") {
    const all = await db.select().from(kitchenComponent).orderBy(asc(kitchenComponent.sortOrder));
    const i = all.findIndex((c) => c.id === a.id);
    const j = i + a.dir;
    if (i < 0 || j < 0 || j >= all.length) return {};
    [all[i], all[j]] = [all[j], all[i]];
    await db.transaction(async (tx) => {
      for (const [n, c] of all.entries()) await tx.update(kitchenComponent).set({ sortOrder: n + 1 }).where(eq(kitchenComponent.id, c.id));
    });
    return {};
  }
  await db.transaction(async (tx) => {
    await tx.delete(variantKitchenComponent).where(eq(variantKitchenComponent.variantId, a.variantId));
    if (a.counts.length) await tx.insert(variantKitchenComponent).values(a.counts.map((c) => ({ variantId: a.variantId, componentId: c.componentId, qty: c.qty })));
  });
  return {};
}
