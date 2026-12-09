import { sql } from "drizzle-orm";
import { boolean, check, index, integer, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { aliasSourceEnum, channelEnum } from "./enums";

export const category = pgTable("category", {
  id: text("id").primaryKey(), // 'burgers', 'bites', 'beverages', 'add-ons'
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const menuItem = pgTable("menu_item", {
  id: text("id").primaryKey(), // slug, e.g. 'burger-fries'
  name: text("name").notNull(),
  categoryId: text("category_id")
    .notNull()
    .references(() => category.id),
  photoPath: text("photo_path"), // Supabase Storage object path
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
});

/** A sellable thing with its own Product ID (BG003, BB001, BV016, BX001…). */
export const variant = pgTable(
  "variant",
  {
    productId: text("product_id").primaryKey(),
    menuItemId: text("menu_item_id")
      .notNull()
      .references(() => menuItem.id),
    optionLabel: text("option_label"), // 'Single', 'Double', 'with Chili'… null = no options
    displayName: text("display_name").notNull(), // 'Triple Burger Fries'
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
    grabAvailable: boolean("grab_available").notNull().default(true),
  },
  (t) => [index("variant_menu_item_idx").on(t.menuItemId)],
);

/** Effective-dated, hand-set price per variant per channel. Latest row with effective_from <= now wins. */
export const variantPrice = pgTable(
  "variant_price",
  {
    id: serial("id").primaryKey(),
    variantId: text("variant_id")
      .notNull()
      .references(() => variant.productId),
    channel: channelEnum("channel").notNull(),
    priceCents: integer("price_cents").notNull(),
    /** Grab only: net per unit to the store. Null = defaults to Store price. */
    netCents: integer("net_cents"),
    effectiveFrom: timestamp("effective_from", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("variant_price_unique").on(t.variantId, t.channel, t.effectiveFrom),
    check("variant_price_nonneg", sql`${t.priceCents} >= 0 AND (${t.netCents} IS NULL OR ${t.netCents} >= 0)`),
    check("variant_price_net_grab_only", sql`${t.netCents} IS NULL OR ${t.channel} = 'grab'`),
  ],
);

/** Many old/new POS names -> one Product ID. alias_norm = lowercased, whitespace-collapsed, Grab marker stripped. */
export const productAlias = pgTable("product_alias", {
  aliasNorm: text("alias_norm").primaryKey(),
  aliasRaw: text("alias_raw").notNull(),
  variantId: text("variant_id")
    .notNull()
    .references(() => variant.productId),
  source: aliasSourceEnum("source").notNull(),
});
