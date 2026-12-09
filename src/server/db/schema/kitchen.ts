import { boolean, check, integer, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { variant } from "./menu";
import { salesOrder } from "./sales";

/** Something the cook makes and counts down on the Kitchen screen (Patty, Bacon, Fries, …). DECISIONS §3. */
export const kitchenComponent = pgTable("kitchen_component", {
  id: text("id").primaryKey(), // 'patty'
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
});

/** How many of each component one serving of a menu option needs (owner-editable in Admin → Kitchen). */
export const variantKitchenComponent = pgTable(
  "variant_kitchen_component",
  {
    variantId: text("variant_id")
      .notNull()
      .references(() => variant.productId),
    componentId: text("component_id")
      .notNull()
      .references(() => kitchenComponent.id),
    qty: integer("qty").notNull(),
  },
  (t) => [primaryKey({ columns: [t.variantId, t.componentId] }), check("vkc_qty_positive", sql`${t.qty} > 0`)],
);

/**
 * How many of a kitchen task the cook has ticked off for an order. `key` is a component id ('patty') or
 * 'drink:<variantId>' for a beverage. Needed amounts are computed from the order lines; only progress is stored.
 */
export const kitchenProgress = pgTable(
  "kitchen_progress",
  {
    orderId: uuid("order_id")
      .notNull()
      .references(() => salesOrder.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    done: integer("done").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.key] }), check("kp_done_nonneg", sql`${t.done} >= 0`)],
);
