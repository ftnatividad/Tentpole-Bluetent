import { describe, expect, it } from "vitest";
import {
  cleanReceiptLines,
  createsRecipeLoop,
  isScheduled,
  nextProductId,
  nextRecipeId,
  parseQty,
  priceStart,
  uniqueSlug,
  yieldFractionToPercent,
  yieldPercentToFraction,
} from "@/lib/admin";
import { resolvePrice, type PriceRow } from "@/lib/pricing";
import { suggestGrabPriceCents } from "@/lib/money";

describe("new IDs", () => {
  it("product IDs continue the category's sequence and never reuse", () => {
    const ids = ["BV001", "BV016", "BV023", "BG036", "BB009"];
    expect(nextProductId(ids, "beverages")).toBe("BV024");
    expect(nextProductId(ids, "burgers")).toBe("BG037");
    expect(nextProductId(ids, "add-ons")).toBe("BX001");
    expect(() => nextProductId(ids, "mystery")).toThrow();
    expect(nextRecipeId(["RCP-001", "RCP-009"])).toBe("RCP-010");
  });
  it("slugs are unique", () => {
    expect(uniqueSlug("Chick n' Mac", [])).toBe("chick-n-mac");
    expect(uniqueSlug("Fries & Dip", ["fries-and-dip"])).toBe("fries-and-dip-2");
  });
});

describe("price dates (never back-dated)", () => {
  const now = new Date("2026-12-10T05:00:00Z"); // 13:00 Manila, 10 Dec
  it("'now' starts immediately; a date starts at 00:00 Manila and must be after today", () => {
    expect(priceStart("now", now)).toBe(now);
    expect(priceStart("2026-12-11", now).toISOString()).toBe("2026-12-10T16:00:00.000Z");
    expect(() => priceStart("2026-12-10", now)).toThrow(/after today/);
    expect(() => priceStart("2026-12-01", now)).toThrow();
    expect(() => priceStart("2026-02-30", now)).toThrow();
  });
  it("a scheduled price takes over on its date; until then the old one applies", () => {
    const rows: PriceRow[] = [
      { variantId: "BV001", channel: "store", priceCents: 8500, netCents: null, effectiveFrom: new Date("2026-09-19T16:00:00Z") },
      { variantId: "BV001", channel: "store", priceCents: 9000, netCents: null, effectiveFrom: priceStart("2026-12-15", now) },
    ];
    expect(resolvePrice(rows, "BV001", "store", now)?.priceCents).toBe(8500);
    expect(resolvePrice(rows, "BV001", "store", new Date("2026-12-14T15:59:59Z"))?.priceCents).toBe(8500);
    expect(resolvePrice(rows, "BV001", "store", new Date("2026-12-14T16:00:00Z"))?.priceCents).toBe(9000);
    expect(isScheduled(rows[1].effectiveFrom, now)).toBe(true);
    expect(isScheduled(rows[0].effectiveFrom, now)).toBe(false);
  });
});

describe("Grab price helper", () => {
  it("Store × (1 + markup), rounded to the nearest ₱5", () => {
    expect(suggestGrabPriceCents(8000, 30)).toBe(10500); // 104 -> 105
    expect(suggestGrabPriceCents(19500, 30)).toBe(25500); // 253.5 -> 255
    expect(suggestGrabPriceCents(10000, 0)).toBe(10000);
  });
});

describe("recipe inputs", () => {
  it("yield % <-> stored fraction", () => {
    expect(yieldPercentToFraction("66.06")).toBe("0.6606");
    expect(yieldPercentToFraction("")).toBeNull();
    expect(() => yieldPercentToFraction("0")).toThrow();
    expect(() => yieldPercentToFraction("120")).toThrow();
    expect(yieldFractionToPercent("0.6100")).toBe("61");
    expect(yieldFractionToPercent(null)).toBe("");
  });
  it("quantities: positive, up to 4 decimals, blank = unknown", () => {
    expect(parseQty("15")).toBe("15");
    expect(parseQty("0.5")).toBe("0.5");
    expect(parseQty("15.0000")).toBe("15.0000");
    expect(parseQty(" ")).toBeNull();
    expect(() => parseQty("0")).toThrow();
    expect(() => parseQty("-2")).toThrow();
    expect(() => parseQty("1.23456")).toThrow();
    expect(() => parseQty("abc")).toThrow();
  });
  it("detects sub-recipes that would use themselves", () => {
    const uses = new Map([
      ["RCP-002", ["RCP-003"]],
      ["RCP-003", []],
    ]);
    expect(createsRecipeLoop("RCP-001", ["RCP-002"], uses)).toBe(false);
    expect(createsRecipeLoop("RCP-003", ["RCP-002"], uses)).toBe(true); // 003 -> 002 -> 003
    expect(createsRecipeLoop("RCP-001", ["RCP-001"], uses)).toBe(true);
  });
});

describe("receipt text", () => {
  it("drops blanks, enforces 4 lines of 32 characters", () => {
    expect(cleanReceiptLines(["  58 Siapno Road ", "", "Baguio City"])).toEqual(["58 Siapno Road", "Baguio City"]);
    expect(() => cleanReceiptLines(["x".repeat(33)])).toThrow(/32/);
    expect(() => cleanReceiptLines(["a", "b", "c", "d", "e"])).toThrow(/4/);
  });
});
