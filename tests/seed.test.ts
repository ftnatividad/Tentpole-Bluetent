import { beforeAll, describe, expect, it } from "vitest";
import { aliasNorm, hasGrabMarker, merchantKey, slugify } from "@/lib/import/normalize";
import { buildSeedPlan, type SeedPlan } from "../scripts/seed/build";
import { readCsv, readMeasuredYields } from "../scripts/seed/readers";

describe("normalize", () => {
  it("strips the Kyte Grab marker (real emoji and mojibake)", () => {
    expect(aliasNorm("ðŸŸ¢Chilidog")).toBe("chilidog");
    expect(aliasNorm("\u{1F7E2} Chilidog")).toBe("chilidog");
    expect(hasGrabMarker("ðŸŸ¢Chilidog")).toBe(true);
    expect(aliasNorm("  (D)  Burger   Fries ")).toBe("(d) burger fries");
  });
  it("slugs and merchant keys", () => {
    expect(slugify("Paper Bag #10")).toBe("paper-bag-10");
    expect(slugify("Box of Fries with Chili & Bacon")).toBe("box-of-fries-with-chili-and-bacon");
    expect(merchantKey("Save More")).toBe(merchantKey("saveMore"));
    expect(merchantKey("Victoria Supermart")).not.toBe(merchantKey("Victoria SuperMarket Mabini"));
  });
});

describe("seed plan from real /data", () => {
  let plan: SeedPlan;
  beforeAll(async () => {
    const yields = await readMeasuredYields();
    plan = buildSeedPlan({
      mapping: readCsv("product_mapping_and_prices.csv"),
      master: readCsv("product_master.csv"),
      bom: readCsv("menu_bom.csv"),
      subRecipes: readCsv("subrecipes.csv"),
      subRecipeLines: readCsv("subrecipe_lines.csv", { skipLeadingBlank: true }),
      purchases: readCsv("purchases.csv"),
      historyLines: readCsv("history_order_lines_kyte.csv"),
      measuredYields: yields.measured,
    });
  }, 60_000);

  it("menu: 68 variants (61 from CSV + 7 added), 56 active, 56 Store and 55 Grab prices", () => {
    expect(plan.stats.variants).toBe(68);
    expect(plan.stats.activeVariants).toBe(56);
    expect(plan.stats.storePrices).toBe(56);
    expect(plan.stats.grabPrices).toBe(55);
  });

  it("beverages are three option groups: Shake (6), Smoothie (9), Coffee (8)", () => {
    const opts = (item: string) => plan.variants.filter((v) => v.menuItemId === item).map((v) => v.optionLabel);
    expect(opts("shake")).toEqual(["Strawberry", "Mango", "Banana", "Melon", "Avocado", "Guyabano"]);
    expect(opts("smoothie")).toHaveLength(9);
    expect(opts("smoothie").slice(-3)).toEqual(["Lemon and Mint", "Strawberry Lemon Mint", "Mango Lemon Mint"]);
    expect(opts("coffee")).toHaveLength(8);
    expect(plan.menuItems.filter((m) => m.categoryId === "beverages").map((m) => m.name)).toEqual(["Shake", "Smoothie", "Coffee"]);
    const price = (id: string, ch: "store" | "grab") => plan.prices.find((p) => p.variantId === id && p.channel === ch)?.priceCents;
    // Every shake costs the same per channel; every smoothie too.
    for (const item of ["shake", "smoothie"]) {
      const ids = plan.variants.filter((v) => v.menuItemId === item).map((v) => v.productId);
      expect(new Set(ids.map((id) => price(id, "store"))).size).toBe(1);
      expect(new Set(ids.map((id) => price(id, "grab"))).size).toBe(1);
    }
    expect(price("BV020", "store")).toBe(10000); // Mocha Latte
    expect(price("BV021", "store")).toBe(12000); // Choco Banana
    expect(price("BV020", "grab")).toBe(13000); // Mocha Latte on Grab
    expect(price("BV023", "grab")).toBe(15500); // Avocado Frappe on Grab
    expect(plan.variants.find((v) => v.productId === "BV016")?.grabAvailable).toBe(false); // 8oz Americano stays Store-only
  });

  it("renames: Chick n' Mac / Chick n' Fries", () => {
    expect(plan.menuItems.find((m) => m.id === "chicken-mac")?.name).toBe("Chick n' Mac");
    expect(plan.variants.find((v) => v.productId === "BB008")?.displayName).toBe("Double Chick n' Fries");
  });

  it("prices are hand-set, never derived (BLT Burger Store 190 / Grab 245 per owner fix 2026-12-12; BG003 Store 195 / Grab 250)", () => {
    const price = (id: string, ch: "store" | "grab") => plan.prices.find((p) => p.variantId === id && p.channel === ch)?.priceCents;
    expect(price("BG013", "store")).toBe(19000);
    expect(price("BG013", "grab")).toBe(24500);
    expect(price("BG003", "store")).toBe(19500);
    expect(price("BG003", "grab")).toBe(25000);
    expect(price("BV016", "grab")).toBeUndefined();
    expect(plan.variants.find((v) => v.productId === "BV016")?.grabAvailable).toBe(false);
  });

  it("prices take effect 2026-09-20 00:00 Manila", () => {
    expect(plan.prices[0].effectiveFrom.toISOString()).toBe("2026-09-19T16:00:00.000Z");
  });

  it("discontinued bacon-only sandwiches stay separate from active burgers", () => {
    const blt = plan.variants.find((v) => v.productId === "BG029")!;
    const bltBurger = plan.variants.find((v) => v.productId === "BG013")!;
    expect(blt.active).toBe(false);
    expect(blt.menuItemId).not.toBe(bltBurger.menuItemId);
    expect(plan.aliases.find((a) => a.aliasNorm === "blt")?.variantId).toBe("BG029");
    expect(plan.aliases.find((a) => a.aliasNorm === "blt burger")?.variantId).toBe("BG013");
  });

  it("BOM: 334 lines, 31 without quantity", () => {
    expect(plan.stats.bomLines).toBe(334);
    expect(plan.stats.bomLinesMissingQty).toBe(31);
    expect(plan.bomLines.every((b) => (b.ingredientId == null) !== (b.subRecipeId == null))).toBe(true);
  });

  it("purchases: 120 blank rows skipped, 208 uncategorised kept for review", () => {
    expect(plan.stats.purchasesBlankRowsSkipped).toBe(120);
    expect(plan.stats.purchasesUncategorised).toBe(208);
    expect(plan.purchases.every((p) => Number.isInteger(p.totalCents) && Number.isInteger(p.packCostCents))).toBe(true);
    expect(new Set(plan.purchases.map((p) => p.legacyId)).size).toBe(plan.purchases.length);
  });

  it("measured yields applied; ingredient ids unique", () => {
    expect(plan.ingredients.find((i) => i.name === "Lettuce")?.edibleYieldPct).toBe("0.6606");
    expect(plan.ingredients.find((i) => i.name === "Mango")?.edibleYieldPct).toBe("0.61");
    expect(new Set(plan.ingredients.map((i) => i.id)).size).toBe(plan.ingredients.length);
    expect(new Set(plan.skus.map((s) => s.id)).size).toBe(plan.skus.length);
  });

  it("every change is logged", () => {
    expect(plan.log.some((e) => e.message.includes("ING-060"))).toBe(true);
    expect(plan.log.some((e) => e.action === "merged" && e.message.includes("SaveMore"))).toBe(true);
  });
});
