import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { ingredientKindEnum, purchaseCategoryEnum, purchaseSourceEnum, stdUnitEnum } from "./enums";
import { variant } from "./menu";

/** Generic ingredient / packaging — the level recipes and BOM lines refer to ("Mayonnaise", "Fries", "Plastic Cup"). */
export const ingredient = pgTable("ingredient", {
  id: text("id").primaryKey(), // slug, e.g. 'mayonnaise'
  name: text("name").notNull().unique(),
  kind: ingredientKindEnum("kind").notNull(),
  stdUnit: stdUnitEnum("std_unit").notNull(),
  /** 0 < yield <= 1. Null = unknown (treated as cost incomplete for produce). */
  edibleYieldPct: numeric("edible_yield_pct", { precision: 6, scale: 4 }),
  active: boolean("active").notNull().default(true),
});

/** A specific purchasable product / brand pack (ING-019 Herman Mayonnaise 907 g, PKG-005 Plastic Cup). */
export const sku = pgTable(
  "sku",
  {
    id: text("id").primaryKey(),
    ingredientId: text("ingredient_id")
      .notNull()
      .references(() => ingredient.id),
    name: text("name").notNull(),
    brand: text("brand"),
    /** Quantity per pack in the ingredient's std unit. Null = unknown. */
    packQty: numeric("pack_qty", { precision: 14, scale: 4 }),
    active: boolean("active").notNull().default(true),
  },
  (t) => [index("sku_ingredient_idx").on(t.ingredientId)],
);

export const subRecipe = pgTable("sub_recipe", {
  id: text("id").primaryKey(), // RCP-001
  name: text("name").notNull().unique(),
  yieldUnit: stdUnitEnum("yield_unit").notNull(),
  batchYield: numeric("batch_yield", { precision: 14, scale: 4 }),
  active: boolean("active").notNull().default(true),
});

export const subRecipeLine = pgTable(
  "sub_recipe_line",
  {
    id: serial("id").primaryKey(),
    subRecipeId: text("sub_recipe_id")
      .notNull()
      .references(() => subRecipe.id),
    ingredientId: text("ingredient_id").references(() => ingredient.id),
    childSubRecipeId: text("child_sub_recipe_id").references(() => subRecipe.id),
    /** Batch quantity in the component's std unit. Null = unknown (cost incomplete). */
    qty: numeric("qty", { precision: 14, scale: 4 }),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [
    check("sub_recipe_line_one_ref", sql`num_nonnulls(${t.ingredientId}, ${t.childSubRecipeId}) = 1`),
    check("sub_recipe_line_not_self", sql`${t.childSubRecipeId} IS NULL OR ${t.childSubRecipeId} <> ${t.subRecipeId}`),
    index("sub_recipe_line_recipe_idx").on(t.subRecipeId),
  ],
);

/** Per-serving component of a sellable variant. Total qty = qty_per_serving × multiplier. */
export const bomLine = pgTable(
  "bom_line",
  {
    id: serial("id").primaryKey(),
    variantId: text("variant_id")
      .notNull()
      .references(() => variant.productId),
    ingredientId: text("ingredient_id").references(() => ingredient.id),
    subRecipeId: text("sub_recipe_id").references(() => subRecipe.id),
    qtyPerServing: numeric("qty_per_serving", { precision: 14, scale: 4 }),
    multiplier: integer("multiplier").notNull().default(1),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [
    check("bom_line_one_ref", sql`num_nonnulls(${t.ingredientId}, ${t.subRecipeId}) = 1`),
    check("bom_line_multiplier_pos", sql`${t.multiplier} >= 1`),
    index("bom_line_variant_idx").on(t.variantId),
  ],
);

/** Manual cost per std unit (e.g. wet-market items with no receipts). Overrides the computed 90-day average from effective_from. */
export const ingredientCostOverride = pgTable(
  "ingredient_cost_override",
  {
    id: serial("id").primaryKey(),
    ingredientId: text("ingredient_id")
      .notNull()
      .references(() => ingredient.id),
    unitCost: numeric("unit_cost", { precision: 14, scale: 6 }).notNull(), // pesos per std unit
    effectiveFrom: date("effective_from").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ingredient_cost_override_idx").on(t.ingredientId, t.effectiveFrom)],
);

export const merchant = pgTable("merchant", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
});

export const merchantAlias = pgTable("merchant_alias", {
  aliasNorm: text("alias_norm").primaryKey(),
  merchantId: integer("merchant_id")
    .notNull()
    .references(() => merchant.id),
});

export const purchase = pgTable(
  "purchase",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    legacyId: text("legacy_id").unique(), // PUR-00001 from the workbook
    purchasedOn: date("purchased_on").notNull(),
    merchantId: integer("merchant_id").references(() => merchant.id),
    description: text("description").notNull(),
    skuId: text("sku_id").references(() => sku.id),
    ingredientId: text("ingredient_id").references(() => ingredient.id),
    packCostCents: integer("pack_cost_cents").notNull(),
    packs: numeric("packs", { precision: 12, scale: 3 }).notNull(),
    totalCents: integer("total_cents").notNull(),
    /** Required for new entries; legacy rows may be blank until reviewed (excluded from profit). */
    category: purchaseCategoryEnum("category"),
    usedFor: text("used_for"),
    source: purchaseSourceEnum("source").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("purchase_category_required", sql`${t.category} IS NOT NULL OR ${t.source} = 'legacy_import'`),
    check("purchase_amounts_nonneg", sql`${t.packCostCents} >= 0 AND ${t.totalCents} >= 0 AND ${t.packs} > 0`),
    index("purchase_date_idx").on(t.purchasedOn),
    index("purchase_ingredient_idx").on(t.ingredientId),
  ],
);
