/** POS cart: one line per variant (tapping the same item again adds to its quantity). Prices are never stored here. */
export interface CartLine {
  variantId: string;
  qty: number;
}

export const MAX_LINE_QTY = 99;
export const MAX_CART_LINES = 50;

export function addToCart(lines: readonly CartLine[], variantId: string, qty = 1): CartLine[] {
  const i = lines.findIndex((l) => l.variantId === variantId);
  if (i === -1) {
    if (lines.length >= MAX_CART_LINES) return [...lines];
    return [...lines, { variantId, qty: Math.min(qty, MAX_LINE_QTY) }];
  }
  return lines.map((l, j) => (j === i ? { ...l, qty: Math.min(l.qty + qty, MAX_LINE_QTY) } : l));
}

/** Sets a line's quantity; 0 or less removes it. */
export function setLineQty(lines: readonly CartLine[], variantId: string, qty: number): CartLine[] {
  if (qty <= 0) return lines.filter((l) => l.variantId !== variantId);
  return lines.map((l) => (l.variantId === variantId ? { ...l, qty: Math.min(Math.floor(qty), MAX_LINE_QTY) } : l));
}

export function cartItemCount(lines: readonly CartLine[]): number {
  return lines.reduce((n, l) => n + l.qty, 0);
}

/** Merges duplicate variants (defensive: the server accepts any client payload). */
export function mergeLines(lines: readonly CartLine[]): CartLine[] {
  let out: CartLine[] = [];
  for (const l of lines) out = addToCart(out, l.variantId, l.qty);
  return out;
}
