import { describe, expect, it } from "vitest";
import { normalizeGrabRef, priceCart, resolvePrice, type PriceBook, type PriceRow } from "@/lib/pricing";

const d = (s: string) => new Date(s);

const rows: PriceRow[] = [
  { variantId: "BG003", channel: "store", priceCents: 19500, netCents: null, effectiveFrom: d("2026-09-19T16:00:00Z") },
  { variantId: "BG003", channel: "grab", priceCents: 25000, netCents: null, effectiveFrom: d("2026-09-19T16:00:00Z") },
  { variantId: "BG003", channel: "store", priceCents: 20000, netCents: null, effectiveFrom: d("2027-01-01T00:00:00Z") },
];

describe("resolvePrice", () => {
  it("picks latest effective row at the given time", () => {
    expect(resolvePrice(rows, "BG003", "store", d("2026-12-09T05:00:00Z"))?.priceCents).toBe(19500);
    expect(resolvePrice(rows, "BG003", "store", d("2027-02-01T00:00:00Z"))?.priceCents).toBe(20000);
  });
  it("returns null before any price or for unknown channel/variant", () => {
    expect(resolvePrice(rows, "BG003", "store", d("2026-01-01T00:00:00Z"))).toBeNull();
    expect(resolvePrice(rows, "BV016", "grab", d("2026-12-09T05:00:00Z"))).toBeNull();
  });
  it("never derives grab from store", () => {
    expect(resolvePrice(rows, "BG003", "grab", d("2027-02-01T00:00:00Z"))?.priceCents).toBe(25000);
  });
});

describe("priceCart", () => {
  const book: PriceBook = new Map([
    ["BG003", { store: { priceCents: 19500, netCents: null }, grab: { priceCents: 25000, netCents: null }, grabAvailable: true }],
    ["BG013", { store: { priceCents: 19000, netCents: null }, grab: { priceCents: 19000, netCents: 17000 }, grabAvailable: true }],
    ["BV016", { store: { priceCents: 6000, netCents: null }, grab: null, grabAvailable: false }],
  ]);
  const cart = [
    { variantId: "BG003", qty: 2 },
    { variantId: "BV016", qty: 1 },
  ];

  it("prices store cart", () => {
    const r = priceCart(cart, "store", book);
    expect(r.unavailable).toEqual([]);
    expect(r.subtotalCents).toBe(2 * 19500 + 6000);
    expect(r.lines[0].netUnitPriceCents).toBe(19500);
  });
  it("switching to grab reprices and flags store-only items", () => {
    const r = priceCart(cart, "grab", book);
    expect(r.unavailable).toEqual(["BV016"]);
    expect(r.subtotalCents).toBe(50000);
    // net defaults to Store price when no explicit Grab net
    expect(r.lines[0].netUnitPriceCents).toBe(19500);
  });
  it("uses explicit grab net when set", () => {
    const r = priceCart([{ variantId: "BG013", qty: 1 }], "grab", book);
    expect(r.lines[0]).toMatchObject({ unitPriceCents: 19000, netUnitPriceCents: 17000 });
  });
  it("unknown variant is unavailable", () => {
    expect(priceCart([{ variantId: "XX1", qty: 1 }], "store", book).unavailable).toEqual(["XX1"]);
  });
});

describe("normalizeGrabRef", () => {
  it("accepts digits and existing prefix", () => {
    expect(normalizeGrabRef("123")).toBe("GF-123");
    expect(normalizeGrabRef(" gf-0456 ")).toBe("GF-0456");
    expect(normalizeGrabRef("GF789")).toBe("GF-789");
  });
  it("rejects empty or non-digit input", () => {
    expect(normalizeGrabRef("")).toBeNull();
    expect(normalizeGrabRef("GF-")).toBeNull();
    expect(normalizeGrabRef("12a")).toBeNull();
  });
});
