import { describe, expect, it } from "vitest";
import { addMonths, datesBetween, manilaClock, manilaInstant, monthRange, weekStart } from "@/lib/business-date";
import { addToCart, cartItemCount, MAX_LINE_QTY, mergeLines, setLineQty } from "@/lib/cart";
import { afterGrabCommission, dailyTotals, orderReceipt, summarizeDay, type OrderView } from "@/lib/orders";
import { menuPriceBook, priceRange, type PosMenu } from "@/lib/pos-menu";
import { priceCart } from "@/lib/pricing";
import { layoutReceipt } from "@/lib/receipt/layout32";

describe("cart", () => {
  it("adds, merges and removes lines", () => {
    let c = addToCart([], "BG003");
    c = addToCart(c, "BV001");
    c = addToCart(c, "BG003");
    expect(c).toEqual([
      { variantId: "BG003", qty: 2 },
      { variantId: "BV001", qty: 1 },
    ]);
    expect(cartItemCount(c)).toBe(3);
    c = setLineQty(c, "BG003", 0);
    expect(c).toEqual([{ variantId: "BV001", qty: 1 }]);
  });
  it("caps quantity", () => {
    expect(addToCart([{ variantId: "A", qty: 98 }], "A", 5)[0].qty).toBe(MAX_LINE_QTY);
    expect(setLineQty([{ variantId: "A", qty: 1 }], "A", 500)[0].qty).toBe(MAX_LINE_QTY);
  });
  it("merges duplicate variants from a client payload", () => {
    expect(mergeLines([{ variantId: "A", qty: 1 }, { variantId: "B", qty: 2 }, { variantId: "A", qty: 3 }])).toEqual([
      { variantId: "A", qty: 4 },
      { variantId: "B", qty: 2 },
    ]);
  });
});

describe("Manila clock helpers", () => {
  it("formats and builds Manila wall-clock times", () => {
    expect(manilaClock(new Date("2026-12-10T05:07:00Z"))).toBe("13:07");
    expect(manilaClock(new Date("2026-12-10T16:00:00Z"))).toBe("00:00");
    expect(manilaInstant("2026-12-10", "15:30").toISOString()).toBe("2026-12-10T07:30:00.000Z");
    expect(manilaInstant("2026-12-10", "00:15").toISOString()).toBe("2026-12-09T16:15:00.000Z");
    expect(() => manilaInstant("2026-12-10", "25:00")).toThrow();
  });
});

const menu: PosMenu = {
  categories: [
    {
      id: "burgers",
      name: "Burgers",
      items: [
        {
          id: "burger-fries",
          name: "Burger Fries",
          photoPath: null,
          variants: [
            { id: "BG001", label: "Single", name: "Single Burger Fries", storeCents: 13500, grabCents: 17000 },
            { id: "BG002", label: "Double", name: "Double Burger Fries", storeCents: 16500, grabCents: 21000 },
          ],
        },
      ],
    },
    {
      id: "beverages",
      name: "Beverages",
      items: [{ id: "americano-8", name: "8oz Americano", photoPath: null, variants: [{ id: "BV016", label: null, name: "8oz Americano", storeCents: 6000, grabCents: null }] }],
    },
  ],
};

describe("POS menu pricing", () => {
  const book = menuPriceBook(menu);
  it("shows price ranges per channel; store-only items have none on Grab", () => {
    expect(priceRange(menu.categories[0].items[0], "store")).toEqual({ min: 13500, max: 16500 });
    expect(priceRange(menu.categories[0].items[0], "grab")).toEqual({ min: 17000, max: 21000 });
    expect(priceRange(menu.categories[1].items[0], "grab")).toBeNull();
  });
  it("switching the cart to Grab reprices it and flags the 8oz Americano", () => {
    const cart = [
      { variantId: "BG002", qty: 2 },
      { variantId: "BV016", qty: 1 },
    ];
    expect(priceCart(cart, "store", book).subtotalCents).toBe(2 * 16500 + 6000);
    const g = priceCart(cart, "grab", book);
    expect(g.subtotalCents).toBe(2 * 21000);
    expect(g.unavailable).toEqual(["BV016"]);
  });
});

function order(p: Partial<OrderView>): OrderView {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    dailyNumber: 1,
    number: "001",
    businessDate: "2026-12-10",
    createdAt: "2026-12-10T05:00:00.000Z",
    time: "13:00",
    channel: "store",
    grabRef: null,
    service: null,
    status: "placed",
    voidReason: null,
    pickupTime: null,
    subtotalCents: 0,
    netCents: 0,
    expectedSettlementDate: null,
    lines: [],
    print: null,
    ...p,
  };
}

describe("summarizeDay", () => {
  const orders = [
    order({ subtotalCents: 33000, netCents: 33000, lines: [{ lineNo: 1, variantId: "BG002", name: "Double Burger Fries", qty: 2, unitPriceCents: 16500, lineTotalCents: 33000 }] }),
    order({
      channel: "grab",
      grabRef: "GF-12",
      subtotalCents: 21000,
      netCents: 16500,
      lines: [{ lineNo: 1, variantId: "BG002", name: "Double Burger Fries", qty: 1, unitPriceCents: 21000, lineTotalCents: 21000 }],
    }),
    order({
      status: "voided",
      voidReason: "Test order",
      subtotalCents: 6000,
      netCents: 6000,
      lines: [{ lineNo: 1, variantId: "BV016", name: "8oz Americano", qty: 1, unitPriceCents: 6000, lineTotalCents: 6000 }],
    }),
  ];
  const s = summarizeDay(orders);
  it("excludes voided orders from every total", () => {
    expect(s.orders).toBe(2);
    expect(s.voided).toBe(1);
    expect(s.salesCents).toBe(54000);
    expect(s.netCents).toBe(49500);
    expect(s.averageCents).toBe(27000);
    expect(s.items).toEqual([{ name: "Double Burger Fries", qty: 3, salesCents: 54000 }]);
  });
  it("splits by channel", () => {
    expect(s.store).toEqual({ orders: 1, salesCents: 33000, netCents: 33000 });
    expect(s.grab).toEqual({ orders: 1, salesCents: 21000, netCents: 16500 });
  });
  it("handles an empty day", () => {
    expect(summarizeDay([])).toMatchObject({ orders: 0, salesCents: 0, averageCents: 0, items: [] });
  });
});

describe("orderReceipt", () => {
  it("builds a Grab receipt with the GF- number, daily number and reprint flag", () => {
    const o = order({
      dailyNumber: 7,
      number: "007",
      channel: "grab",
      grabRef: "GF-305",
      pickupTime: "15:30",
      subtotalCents: 21000,
      lines: [{ lineNo: 1, variantId: "BG002", name: "Double Burger Fries", qty: 1, unitPriceCents: 21000, lineTotalCents: 21000 }],
    });
    const m = orderReceipt(o, { header: ["58 Siapno Road, Baguio City"], footer: ["Thank you!"] }, true);
    expect(m).toMatchObject({ orderNumber: "007", grabRef: "GF-305", totalCents: 21000, isReprint: true, isTest: false, pickupTime: "15:30" });
    const texts = layoutReceipt(m).flatMap((b) => (b.kind === "text" ? [b.text] : []));
    expect(texts).toContain("GF-305");
    expect(texts.some((t) => t.includes("REPRINT"))).toBe(true);
  });
});

describe("transactions periods", () => {
  it("weeks run Monday to Sunday", () => {
    expect(weekStart("2026-12-10")).toBe("2026-12-07"); // Thu -> Mon
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
    expect(weekStart("2026-12-13")).toBe("2026-12-07"); // Sun belongs to the week before
    expect(weekStart("2027-01-01")).toBe("2026-12-28"); // across a year end
  });
  it("month ranges and paging", () => {
    expect(monthRange("2026-02-14")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(monthRange("2028-02-03").to).toBe("2028-02-29");
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-01-15", -1)).toBe("2025-12-15");
    expect(datesBetween("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  });
});

describe("Grab commission (display only)", () => {
  it("shows Grab sales minus 23%, rounded to the centavo", () => {
    expect(afterGrabCommission(100_000)).toBe(77_000);
    expect(afterGrabCommission(25_000)).toBe(19_250);
    expect(afterGrabCommission(12_345)).toBe(9_506); // 9505.65
    expect(afterGrabCommission(0)).toBe(0);
  });
  it("daily totals include empty days and skip voided orders", () => {
    const o = (date: string, channel: "store" | "grab", cents: number, status: "placed" | "voided" = "placed") =>
      ({ businessDate: date, channel, subtotalCents: cents, status }) as OrderView;
    const days = dailyTotals(
      [o("2026-12-07", "store", 10_000), o("2026-12-07", "grab", 25_000), o("2026-12-08", "store", 5_000, "voided")],
      ["2026-12-07", "2026-12-08"],
    );
    expect(days).toEqual([
      { date: "2026-12-07", orders: 2, salesCents: 35_000, storeCents: 10_000, grabCents: 25_000 },
      { date: "2026-12-08", orders: 0, salesCents: 0, storeCents: 0, grabCents: 0 },
    ]);
  });
});