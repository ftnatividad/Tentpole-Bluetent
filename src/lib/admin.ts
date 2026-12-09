import { addDays, businessDateOf, manilaMidnightUtc, parseIsoDate } from "./business-date";

/** Product-ID prefix per menu category (DECISIONS §2.6). Add-ons are BX. */
export const PRODUCT_PREFIX: Record<string, string> = { burgers: "BG", bites: "BB", beverages: "BV", "add-ons": "BX" };

/** Next free product ID for a category, e.g. BV023 -> "BV024". IDs are never reused or renamed (sales point to them). */
export function nextProductId(existingIds: readonly string[], categoryId: string): string {
  const prefix = PRODUCT_PREFIX[categoryId];
  if (!prefix) throw new Error(`No product-ID prefix for category ${categoryId}`);
  return nextNumberedId(existingIds, prefix, "");
}

/** Next sub-recipe ID, e.g. RCP-009 -> "RCP-010". */
export function nextRecipeId(existingIds: readonly string[]): string {
  return nextNumberedId(existingIds, "RCP", "-");
}

function nextNumberedId(existingIds: readonly string[], prefix: string, sep: string): string {
  const re = new RegExp(`^${prefix}${sep}(\\d+)$`);
  let max = 0;
  for (const id of existingIds) {
    const m = re.exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}${sep}${String(max + 1).padStart(3, "0")}`;
}

/** URL-safe id from a name, unique among existing ids ("Chick n' Mac" -> "chick-n-mac", then "chick-n-mac-2"). */
export function uniqueSlug(name: string, existingIds: readonly string[]): string {
  const base =
    name
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "item";
  const taken = new Set(existingIds);
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

/**
 * When a new price starts. "now" = immediately; a date = 00:00 Manila on that date, which must be after today
 * (a price can never be back-dated: old sales and reports must not change).
 */
export function priceStart(from: "now" | string, now: Date): Date {
  if (from === "now") return now;
  parseIsoDate(from);
  if (from <= businessDateOf(now)) throw new Error(`A scheduled price must start after today (earliest ${addDays(businessDateOf(now), 1)}); use "now" for today`);
  return manilaMidnightUtc(from);
}

/** Only prices that have not started yet may be changed or cancelled; past prices are history. */
export function isScheduled(effectiveFrom: Date, now: Date): boolean {
  return effectiveFrom.getTime() > now.getTime();
}

/** Edible yield entered as a percentage (e.g. "66.06") -> stored fraction string "0.6606". Null/blank = unknown. */
export function yieldPercentToFraction(pct: string | number | null | undefined): string | null {
  if (pct === null || pct === undefined || String(pct).trim() === "") return null;
  const n = Number(pct);
  if (!Number.isFinite(n) || n <= 0 || n > 100) throw new Error("Edible yield must be more than 0% and at most 100%");
  return (Math.round(n * 100) / 10000).toFixed(4);
}

export function yieldFractionToPercent(f: string | null): string {
  if (f === null) return "";
  return String(Math.round(Number(f) * 10000) / 100);
}

/** Positive decimal quantity (recipe amounts), or null when blank (= "cost incomplete"). */
export function parseQty(v: string | number | null | undefined): string | null {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const s = String(v).trim();
  if (!/^\d+(\.\d{1,4})?$/.test(s) || Number(s) <= 0) throw new Error(`Quantity "${s}" must be a positive number (up to 4 decimals)`);
  return s;
}

/**
 * Would making `recipeId` use the given child sub-recipes create a loop (A uses B uses … uses A)?
 * `uses` maps each sub-recipe to the sub-recipes its lines use (current data, excluding recipeId's own lines).
 */
export function createsRecipeLoop(recipeId: string, childIds: readonly string[], uses: ReadonlyMap<string, readonly string[]>): boolean {
  const seen = new Set<string>();
  const stack = [...childIds];
  while (stack.length) {
    const id = stack.pop()!;
    if (id === recipeId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...(uses.get(id) ?? []));
  }
  return false;
}

/** Receipt header/footer lines: trimmed, blank lines dropped, at most `max` lines of 32 characters. */
export function cleanReceiptLines(lines: readonly string[], max = 4): string[] {
  const out = lines.map((l) => l.trim()).filter(Boolean);
  if (out.length > max) throw new Error(`At most ${max} lines`);
  for (const l of out) if (l.length > 32) throw new Error(`"${l}" is longer than 32 characters (one receipt line)`);
  return out;
}
