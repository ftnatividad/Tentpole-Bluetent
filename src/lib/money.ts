import Decimal from "decimal.js";

/**
 * Money rules (see CLAUDE.md):
 * - Prices and totals are integer centavos ("cents") everywhere in code and DB.
 * - Per-unit ingredient costs are decimal strings (numeric(14,6) in DB), handled with decimal.js.
 * - Never use JS floating point arithmetic on money. Round only for display.
 */
export type Cents = number;

function assertCents(value: number, label = "amount"): void {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${label} must be an integer number of centavos, got ${value}`);
  }
}

/** Parse a peso amount ("68.25", 80, "1,234.5") into integer centavos. Rejects sub-centavo precision. */
export function pesosToCents(pesos: string | number): Cents {
  const raw = typeof pesos === "number" ? pesos.toString() : pesos.replace(/,/g, "").trim();
  if (raw === "") throw new Error("Empty peso amount");
  const d = new Decimal(raw).times(100);
  if (!d.isInteger()) {
    throw new Error(`Peso amount ${raw} has more than 2 decimal places`);
  }
  return d.toNumber();
}

/** Like pesosToCents but rounds half-up to the nearest centavo (for legacy data); returns whether it rounded. */
export function pesosToCentsRounded(pesos: string | number): { cents: Cents; rounded: boolean } {
  const raw = typeof pesos === "number" ? pesos.toString() : pesos.replace(/,/g, "").trim();
  const d = new Decimal(raw).times(100);
  const r = d.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  return { cents: r.toNumber(), rounded: !r.equals(d) };
}

export function centsToPesoString(cents: Cents): string {
  assertCents(cents);
  return new Decimal(cents).dividedBy(100).toFixed(2);
}

export function lineTotal(unitCents: Cents, qty: number): Cents {
  assertCents(unitCents, "unit price");
  if (!Number.isSafeInteger(qty) || qty <= 0) throw new Error(`Quantity must be a positive integer, got ${qty}`);
  return unitCents * qty;
}

export function sumCents(values: readonly Cents[]): Cents {
  let total = 0;
  for (const v of values) {
    assertCents(v);
    total += v;
  }
  return total;
}

/** On-screen format: "₱1,234.00". */
export function formatPHP(cents: Cents): string {
  assertCents(cents);
  const negative = cents < 0;
  const [whole, frac] = centsToPesoString(Math.abs(cents)).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${negative ? "-" : ""}₱${grouped}.${frac}`;
}

/**
 * Receipt format (thermal printer codepages have no peso sign): "1,234.00".
 * The receipt layout prefixes "P" where needed.
 */
export function formatReceiptAmount(cents: Cents): string {
  return formatPHP(cents).replace("₱", "");
}

/**
 * Optional admin helper only: suggested Grab price = store × (1 + markup%), rounded to nearest ₱5.
 * Never used automatically — the owner always sets Grab prices by hand.
 */
export function suggestGrabPriceCents(storeCents: Cents, markupPercent: number | string): Cents {
  assertCents(storeCents, "store price");
  const pesos = new Decimal(storeCents).dividedBy(100).times(new Decimal(1).plus(new Decimal(markupPercent).dividedBy(100)));
  const roundedTo5 = pesos.dividedBy(5).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).times(5);
  return roundedTo5.times(100).toNumber();
}
