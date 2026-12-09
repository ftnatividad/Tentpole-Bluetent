import type { Cents } from "./money";
import type { Channel, PriceBook } from "./pricing";

/** Menu as sent to the POS (prices already resolved for "now"). */
export interface PosVariant {
  id: string;
  /** 'Single', 'with Chili'… null = item has no options. */
  label: string | null;
  name: string;
  storeCents: Cents | null;
  /** null = not sold on Grab (no Grab price or Grab-unavailable). */
  grabCents: Cents | null;
}

export interface PosItem {
  id: string;
  name: string;
  photoPath: string | null;
  variants: PosVariant[];
}

export interface PosMenu {
  categories: { id: string; name: string; items: PosItem[] }[];
}

export function variantPrice(v: PosVariant, channel: Channel): Cents | null {
  return channel === "grab" ? v.grabCents : v.storeCents;
}

/** Client-side price book for on-screen totals (the server re-prices on save). */
export function menuPriceBook(menu: PosMenu): PriceBook {
  const book = new Map<string, { store: { priceCents: Cents; netCents: null } | null; grab: { priceCents: Cents; netCents: null } | null; grabAvailable: boolean }>();
  for (const c of menu.categories)
    for (const i of c.items)
      for (const v of i.variants)
        book.set(v.id, {
          store: v.storeCents === null ? null : { priceCents: v.storeCents, netCents: null },
          grab: v.grabCents === null ? null : { priceCents: v.grabCents, netCents: null },
          grabAvailable: v.grabCents !== null,
        });
  return book;
}

export function variantIndex(menu: PosMenu): Map<string, PosVariant> {
  const m = new Map<string, PosVariant>();
  for (const c of menu.categories) for (const i of c.items) for (const v of i.variants) m.set(v.id, v);
  return m;
}

/** "₱195" or "₱195–₱300" label for a tile; null when nothing in the item sells on this channel. */
export function priceRange(item: PosItem, channel: Channel): { min: Cents; max: Cents } | null {
  const ps = item.variants.map((v) => variantPrice(v, channel)).filter((p): p is Cents => p !== null);
  if (ps.length === 0) return null;
  return { min: Math.min(...ps), max: Math.max(...ps) };
}
