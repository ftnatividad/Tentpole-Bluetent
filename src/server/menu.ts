import "server-only";
import { asc, eq, lte } from "drizzle-orm";
import { resolvePrice, type PriceBook, type PriceRow } from "@/lib/pricing";
import type { PosMenu } from "@/lib/pos-menu";
import { db } from "@/server/db/client";
import { category, menuItem, variant, variantPrice } from "@/server/db/schema";

/**
 * Active menu with the prices in effect at `at`, for the POS grid, plus the price book the order service
 * uses to re-price every order on the server (client prices are never trusted).
 */
export async function loadPosMenu(at: Date = new Date()): Promise<{ menu: PosMenu; book: PriceBook; names: Map<string, string> }> {
  const [cats, items, variants, prices] = await Promise.all([
    db.select().from(category).orderBy(asc(category.sortOrder)),
    db.select().from(menuItem).where(eq(menuItem.active, true)).orderBy(asc(menuItem.sortOrder)),
    db.select().from(variant).where(eq(variant.active, true)).orderBy(asc(variant.sortOrder)),
    db.select().from(variantPrice).where(lte(variantPrice.effectiveFrom, at)),
  ]);
  const rows: PriceRow[] = prices.map((p) => ({
    variantId: p.variantId,
    channel: p.channel,
    priceCents: p.priceCents,
    netCents: p.netCents,
    effectiveFrom: p.effectiveFrom,
  }));

  const book = new Map<string, { store: ReturnType<typeof resolvePrice>; grab: ReturnType<typeof resolvePrice>; grabAvailable: boolean }>();
  const names = new Map<string, string>();
  const itemIds = new Set(items.map((i) => i.id));
  for (const v of variants) {
    if (!itemIds.has(v.menuItemId)) continue;
    book.set(v.productId, {
      store: resolvePrice(rows, v.productId, "store", at),
      grab: resolvePrice(rows, v.productId, "grab", at),
      grabAvailable: v.grabAvailable,
    });
    names.set(v.productId, v.displayName);
  }

  const menu: PosMenu = {
    categories: cats
      .map((c) => ({
        id: c.id,
        name: c.name,
        items: items
          .filter((i) => i.categoryId === c.id)
          .map((i) => ({
            id: i.id,
            name: i.name,
            photoPath: i.photoPath,
            variants: variants
              .filter((v) => v.menuItemId === i.id)
              .map((v) => {
                const p = book.get(v.productId)!;
                return {
                  id: v.productId,
                  label: v.optionLabel,
                  name: v.displayName,
                  storeCents: p.store?.priceCents ?? null,
                  grabCents: p.grabAvailable ? (p.grab?.priceCents ?? null) : null,
                };
              })
              // A variant with no price on either channel cannot be sold yet.
              .filter((v) => v.storeCents !== null || v.grabCents !== null),
          }))
          .filter((i) => i.variants.length > 0),
      }))
      .filter((c) => c.items.length > 0),
  };
  return { menu, book, names };
}
