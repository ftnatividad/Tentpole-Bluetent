import { describe, expect, it } from "vitest";
import { byDay, byHour, byMonth, type SalesRow } from "@/lib/analytics";

const rows: SalesRow[] = [
  { date: "2026-11-30", hour: 12, channel: "store", orders: 2, salesCents: 30000 },
  { date: "2026-12-01", hour: 13, channel: "store", orders: 1, salesCents: 10500 },
  { date: "2026-12-01", hour: 13, channel: "grab", orders: 1, salesCents: 25000 },
  { date: "2026-12-01", hour: 19, channel: "grab", orders: 1, salesCents: 13000 },
];

describe("analytics buckets", () => {
  it("by day includes empty days and splits Store/Grab", () => {
    const d = byDay(rows, "2026-11-30", "2026-12-02");
    expect(d.map((b) => [b.key, b.orders, b.storeCents, b.grabCents])).toEqual([
      ["2026-11-30", 2, 30000, 0],
      ["2026-12-01", 3, 10500, 38000],
      ["2026-12-02", 0, 0, 0],
    ]);
  });
  it("by month adds up the days of each month", () => {
    const m = byMonth(rows, "2026-11-01", "2026-12-31");
    expect(m.map((b) => [b.key, b.orders, b.storeCents + b.grabCents])).toEqual([
      ["2026-11", 2, 30000],
      ["2026-12", 3, 48500],
    ]);
  });
  it("by hour always shows 12:00–17:00 and adds hours outside them only when they had sales", () => {
    const h = byHour(rows.filter((r) => r.date === "2026-12-01"));
    expect(h.map((b) => b.key)).toEqual(["12", "13", "14", "15", "16", "17", "19"]);
    expect(h[1]).toEqual({ key: "13", orders: 2, storeCents: 10500, grabCents: 25000 });
  });
});
