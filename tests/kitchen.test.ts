import { describe, expect, it } from "vitest";
import { buildBoard, DRINK_PREFIX, orderNeeds, tickTarget, type KitchenOrderInput } from "@/lib/kitchen";

const components = [
  { id: "patty", name: "Patty", sortOrder: 1 },
  { id: "bacon", name: "Bacon", sortOrder: 2 },
  { id: "fries", name: "Fries", sortOrder: 3 },
];
const perServing = new Map([
  ["BG007", [{ componentId: "patty", qty: 3 }, { componentId: "bacon", qty: 3 }, { componentId: "fries", qty: 3 }]],
  ["BG018", [{ componentId: "patty", qty: 2 }, { componentId: "fries", qty: 1 }]],
]);

function order(id: string, n: string, createdAt: string, lines: KitchenOrderInput["lines"], pickupAt: string | null = null): KitchenOrderInput {
  return { id, number: n, createdAt, pickupAt, time: "", pickupTime: null, channel: "store", grabRef: null, lines };
}
const burger = (variantId: string, qty: number, name = variantId) => ({ variantId, name, qty, isDrink: false });
const drink = (variantId: string, qty: number, name: string) => ({ variantId, name, qty, isDrink: true });

describe("kitchen counts", () => {
  it("scales components by quantity; drinks count by cup", () => {
    const needs = orderNeeds([burger("BG007", 2), burger("BG018", 1), drink("BV003", 2, "Mango Shake")], perServing);
    expect(needs.get("patty")?.need).toBe(8); // 3×2 + 2
    expect(needs.get("bacon")?.need).toBe(6);
    expect(needs.get("fries")?.need).toBe(7); // 3×2 + 1 (chili burgers: one portion)
    expect(needs.get(DRINK_PREFIX + "BV003")).toEqual({ label: "Mango Shake", need: 2 });
  });

  it("totals what is left across the queue, components first, then drinks", () => {
    const board = buildBoard(
      [order("a", "001", "2026-12-10T04:00:00Z", [burger("BG018", 1), drink("BV003", 1, "Mango Shake")]), order("b", "002", "2026-12-10T04:01:00Z", [burger("BG007", 1)])],
      components,
      perServing,
      new Map([["a", new Map([["patty", 2]])]]),
    );
    expect(board.totals.map((t) => `${t.label} ${t.remaining}`)).toEqual(["Patty 3", "Bacon 3", "Fries 4", "Mango Shake 1"]);
  });

  it("ticks go first-come-first-served; finished orders leave the queue", () => {
    const orders = [order("a", "001", "2026-12-10T04:00:00Z", [burger("BG018", 1)]), order("b", "002", "2026-12-10T04:01:00Z", [burger("BG018", 1)])];
    let board = buildBoard(orders, components, perServing, new Map());
    expect(tickTarget(board, "patty")).toBe("a");
    board = buildBoard(orders, components, perServing, new Map([["a", new Map([["patty", 2]])]]));
    expect(tickTarget(board, "patty")).toBe("b");
    board = buildBoard(orders, components, perServing, new Map([["a", new Map([["patty", 2], ["fries", 1]])]]));
    expect(board.queue.map((o) => o.number)).toEqual(["002"]);
    expect(tickTarget(board, "bacon")).toBeNull();
  });

  it("pre-orders queue by pick-up time minus 20 minutes", () => {
    const orders = [
      order("pre", "001", "2026-12-10T04:00:00Z", [burger("BG018", 1)], "2026-12-10T06:00:00Z"), // start 05:40
      order("walkin", "002", "2026-12-10T05:00:00Z", [burger("BG018", 1)]),
      order("later", "003", "2026-12-10T05:50:00Z", [burger("BG018", 1)]),
    ];
    const board = buildBoard(orders, components, perServing, new Map());
    expect(board.queue.map((o) => o.number)).toEqual(["002", "001", "003"]);
  });

  it("ignores components that are switched off and items with no kitchen work", () => {
    const board = buildBoard([order("a", "001", "2026-12-10T04:00:00Z", [burger("BG007", 1), burger("BX001", 2)])], components.slice(0, 1), perServing, new Map());
    expect(board.totals.map((t) => t.key)).toEqual(["patty"]);
  });
});
