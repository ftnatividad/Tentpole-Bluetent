import { lineTotal, sumCents, type Cents } from "./money";

export type Channel = "store" | "grab";

export interface PriceRow {
  variantId: string;
  channel: Channel;
  priceCents: Cents;
  /** Grab only: what the store actually nets per unit. */
  netCents: Cents | null;
  effectiveFrom: Date;
}

export interface CurrentPrice {
  priceCents: Cents;
  netCents: Cents | null;
}

/** Latest price row with effectiveFrom <= at for this variant and channel, or null if none (= not sold on that channel). */
export function resolvePrice(rows: readonly PriceRow[], variantId: string, channel: Channel, at: Date): CurrentPrice | null {
  let best: PriceRow | null = null;
  for (const r of rows) {
    if (r.variantId !== variantId || r.channel !== channel) continue;
    if (r.effectiveFrom.getTime() > at.getTime()) continue;
    if (!best || r.effectiveFrom.getTime() > best.effectiveFrom.getTime()) best = r;
  }
  return best ? { priceCents: best.priceCents, netCents: best.netCents } : null;
}

export type PriceBook = ReadonlyMap<string, { store: CurrentPrice | null; grab: CurrentPrice | null; grabAvailable: boolean }>;

export interface CartLineInput {
  variantId: string;
  qty: number;
}

export interface PricedLine {
  variantId: string;
  qty: number;
  unitPriceCents: Cents;
  /** Net per unit: Grab uses its net (default = Store price); Store nets the price itself. */
  netUnitPriceCents: Cents;
  lineTotalCents: Cents;
}

export interface PricedCart {
  lines: PricedLine[];
  /** Variants that cannot be sold on this channel (no price, inactive on Grab). The order cannot be saved while non-empty. */
  unavailable: string[];
  subtotalCents: Cents;
}

/** Prices a cart for a channel. Switching channel = call again with the other channel (DECISIONS §2.1). */
export function priceCart(lines: readonly CartLineInput[], channel: Channel, book: PriceBook): PricedCart {
  const priced: PricedLine[] = [];
  const unavailable: string[] = [];
  for (const l of lines) {
    const entry = book.get(l.variantId);
    const p = entry ? (channel === "grab" ? (entry.grabAvailable ? entry.grab : null) : entry.store) : null;
    if (!p) {
      unavailable.push(l.variantId);
      continue;
    }
    const net = channel === "grab" ? (p.netCents ?? entry?.store?.priceCents ?? p.priceCents) : p.priceCents;
    priced.push({
      variantId: l.variantId,
      qty: l.qty,
      unitPriceCents: p.priceCents,
      netUnitPriceCents: net,
      lineTotalCents: lineTotal(p.priceCents, l.qty),
    });
  }
  return { lines: priced, unavailable, subtotalCents: sumCents(priced.map((l) => l.lineTotalCents)) };
}

/**
 * Grab booking numbers: cashier types digits (a leading "GF-" is tolerated); stored as "GF-" + digits.
 * Returns null if invalid.
 */
export function normalizeGrabRef(input: string): string | null {
  const trimmed = input.trim().toUpperCase().replace(/^GF-?/, "");
  if (!/^\d{1,12}$/.test(trimmed)) return null;
  return `GF-${trimmed}`;
}

export const GRAB_REF_PATTERN = /^GF-\d{1,12}$/;
