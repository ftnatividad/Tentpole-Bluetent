import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { isScheduled, nextProductId, priceStart, uniqueSlug } from "@/lib/admin";
import { pesosToCents } from "@/lib/money";
import { resolvePrice, type PriceRow } from "@/lib/pricing";
import { db } from "@/server/db/client";
import { category, menuItem, setting, variant, variantPrice } from "@/server/db/schema";
import { HttpError } from "@/server/errors";

export const DEFAULT_GRAB_MARKUP_PCT = 30;
const MARKUP_KEY = "admin.grabMarkupPct";

export interface AdminPrice {
  id: number;
  channel: "store" | "grab";
  priceCents: number;
  effectiveFrom: string;
  scheduled: boolean;
}
export interface AdminVariant {
  productId: string;
  menuItemId: string;
  optionLabel: string | null;
  displayName: string;
  sortOrder: number;
  active: boolean;
  grabAvailable: boolean;
  current: { store: number | null; grab: number | null };
  /** Newest first. */
  prices: AdminPrice[];
}
export interface AdminMenu {
  categories: { id: string; name: string }[];
  items: { id: string; name: string; categoryId: string; sortOrder: number; active: boolean }[];
  variants: AdminVariant[];
  grabMarkupPct: number;
}

/** Everything the menu admin edits, including inactive items and full price history. */
export async function loadAdminMenu(now = new Date()): Promise<AdminMenu> {
  const [cats, items, variants, prices, markup] = await Promise.all([
    db.select().from(category).orderBy(asc(category.sortOrder)),
    db.select().from(menuItem).orderBy(asc(menuItem.sortOrder)),
    db.select().from(variant).orderBy(asc(variant.sortOrder)),
    db.select().from(variantPrice),
    db.select().from(setting).where(eq(setting.key, MARKUP_KEY)),
  ]);
  const rows: PriceRow[] = prices.map((p) => ({ ...p }));
  const m = Number(markup[0]?.value);
  return {
    categories: cats.map((c) => ({ id: c.id, name: c.name })),
    items: items.map((i) => ({ id: i.id, name: i.name, categoryId: i.categoryId, sortOrder: i.sortOrder, active: i.active })),
    variants: variants.map((v) => ({
      productId: v.productId,
      menuItemId: v.menuItemId,
      optionLabel: v.optionLabel,
      displayName: v.displayName,
      sortOrder: v.sortOrder,
      active: v.active,
      grabAvailable: v.grabAvailable,
      current: {
        store: resolvePrice(rows, v.productId, "store", now)?.priceCents ?? null,
        grab: resolvePrice(rows, v.productId, "grab", now)?.priceCents ?? null,
      },
      prices: prices
        .filter((p) => p.variantId === v.productId)
        .sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime())
        .map((p) => ({
          id: p.id,
          channel: p.channel,
          priceCents: p.priceCents,
          effectiveFrom: p.effectiveFrom.toISOString(),
          scheduled: isScheduled(p.effectiveFrom, now),
        })),
    })),
    grabMarkupPct: Number.isFinite(m) && m >= 0 ? m : DEFAULT_GRAB_MARKUP_PCT,
  };
}

const name = z.string().trim().min(1, "Name is required").max(60);

export const menuActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("saveItem"), id: z.string().nullish(), name, categoryId: z.string(), active: z.boolean() }),
  z.object({
    action: z.literal("saveVariant"),
    productId: z.string().nullish(),
    menuItemId: z.string(),
    optionLabel: z.string().trim().max(40).nullish(),
    displayName: name,
    active: z.boolean(),
    grabAvailable: z.boolean(),
  }),
  z.object({ action: z.literal("move"), kind: z.enum(["item", "variant"]), id: z.string(), dir: z.union([z.literal(-1), z.literal(1)]) }),
  z.object({
    action: z.literal("setPrice"),
    variantId: z.string(),
    channel: z.enum(["store", "grab"]),
    pesos: z.string().trim().min(1),
    from: z.string(), // "now" or YYYY-MM-DD
  }),
  z.object({ action: z.literal("cancelPrice"), priceId: z.number().int() }),
  z.object({ action: z.literal("setMarkup"), pct: z.number().min(0).max(200) }),
]);
export type MenuAction = z.infer<typeof menuActionSchema>;

export async function runMenuAction(a: MenuAction, now = new Date()): Promise<{ ok: true; id?: string }> {
  switch (a.action) {
    case "saveItem": {
      const cat = await db.select().from(category).where(eq(category.id, a.categoryId));
      if (!cat.length) throw new HttpError(422, "Unknown category");
      if (a.id) {
        const r = await db.update(menuItem).set({ name: a.name, categoryId: a.categoryId, active: a.active }).where(eq(menuItem.id, a.id)).returning();
        if (!r.length) throw new HttpError(404, "Item not found");
        return { ok: true, id: a.id };
      }
      const all = await db.select({ id: menuItem.id, sortOrder: menuItem.sortOrder }).from(menuItem);
      const id = uniqueSlug(a.name, all.map((i) => i.id));
      const sortOrder = Math.max(0, ...all.map((i) => i.sortOrder)) + 1;
      await db.insert(menuItem).values({ id, name: a.name, categoryId: a.categoryId, active: a.active, sortOrder });
      return { ok: true, id };
    }
    case "saveVariant": {
      const [item] = await db.select().from(menuItem).where(eq(menuItem.id, a.menuItemId));
      if (!item) throw new HttpError(404, "Item not found");
      const optionLabel = a.optionLabel?.trim() || null;
      if (a.productId) {
        const r = await db
          .update(variant)
          .set({ menuItemId: a.menuItemId, optionLabel, displayName: a.displayName, active: a.active, grabAvailable: a.grabAvailable })
          .where(eq(variant.productId, a.productId))
          .returning();
        if (!r.length) throw new HttpError(404, "Option not found");
        return { ok: true, id: a.productId };
      }
      const all = await db.select({ id: variant.productId, menuItemId: variant.menuItemId, sortOrder: variant.sortOrder }).from(variant);
      const productId = nextProductId(
        all.map((v) => v.id),
        item.categoryId,
      );
      const sortOrder = Math.max(0, ...all.filter((v) => v.menuItemId === a.menuItemId).map((v) => v.sortOrder)) + 1;
      await db.insert(variant).values({ productId, menuItemId: a.menuItemId, optionLabel, displayName: a.displayName, active: a.active, grabAvailable: a.grabAvailable, sortOrder });
      return { ok: true, id: productId };
    }
    case "move":
      await (a.kind === "item" ? moveItem(a.id, a.dir) : moveVariant(a.id, a.dir));
      return { ok: true };
    case "setPrice": {
      let cents: number;
      let from: Date;
      try {
        cents = pesosToCents(a.pesos);
        from = priceStart(a.from, now);
      } catch (e) {
        throw new HttpError(422, e instanceof Error ? e.message : "Invalid price");
      }
      if (cents < 0 || cents > 10_000_00) throw new HttpError(422, "Price must be between ₱0 and ₱10,000");
      const [v] = await db.select().from(variant).where(eq(variant.productId, a.variantId));
      if (!v) throw new HttpError(404, "Option not found");
      // Re-scheduling the same start replaces that not-yet-started price; past prices are never touched.
      await db
        .insert(variantPrice)
        .values({ variantId: a.variantId, channel: a.channel, priceCents: cents, effectiveFrom: from })
        .onConflictDoUpdate({
          target: [variantPrice.variantId, variantPrice.channel, variantPrice.effectiveFrom],
          set: { priceCents: cents },
          setWhere: sqlFuture(),
        });
      return { ok: true };
    }
    case "cancelPrice": {
      const [p] = await db.select().from(variantPrice).where(eq(variantPrice.id, a.priceId));
      if (!p) throw new HttpError(404, "Price not found");
      if (!isScheduled(p.effectiveFrom, now)) throw new HttpError(409, "This price has already started; set a new price instead");
      await db.delete(variantPrice).where(and(eq(variantPrice.id, a.priceId)));
      return { ok: true };
    }
    case "setMarkup":
      await db.insert(setting).values({ key: MARKUP_KEY, value: a.pct }).onConflictDoUpdate({ target: setting.key, set: { value: a.pct } });
      return { ok: true };
  }
}

function sqlFuture() {
  return sql`${variantPrice.effectiveFrom} > now()`;
}

/** Swap an item with its neighbour in the same category (sort orders are renumbered 1..n first). */
async function moveItem(id: string, dir: -1 | 1) {
  const [it] = await db.select().from(menuItem).where(eq(menuItem.id, id));
  if (!it) throw new HttpError(404, "Item not found");
  const siblings = await db.select().from(menuItem).where(eq(menuItem.categoryId, it.categoryId)).orderBy(asc(menuItem.sortOrder), asc(menuItem.id));
  const order = swap(siblings.map((s) => s.id), id, dir);
  const base = Math.min(...siblings.map((s) => s.sortOrder));
  await db.transaction(async (tx) => {
    for (const [i, sid] of order.entries()) await tx.update(menuItem).set({ sortOrder: base + i }).where(eq(menuItem.id, sid));
  });
}

async function moveVariant(id: string, dir: -1 | 1) {
  const [v] = await db.select().from(variant).where(eq(variant.productId, id));
  if (!v) throw new HttpError(404, "Option not found");
  const siblings = await db.select().from(variant).where(eq(variant.menuItemId, v.menuItemId)).orderBy(asc(variant.sortOrder), asc(variant.productId));
  const order = swap(siblings.map((s) => s.productId), id, dir);
  await db.transaction(async (tx) => {
    for (const [i, sid] of order.entries()) await tx.update(variant).set({ sortOrder: i + 1 }).where(eq(variant.productId, sid));
  });
}

function swap(ids: string[], id: string, dir: -1 | 1): string[] {
  const i = ids.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  const out = [...ids];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}
