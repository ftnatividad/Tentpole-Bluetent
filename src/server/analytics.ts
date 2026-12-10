import "server-only";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { datesBetween } from "@/lib/business-date";
import { MAX_ANALYTICS_DAYS, type SalesRow } from "@/lib/analytics";
import { db } from "@/server/db/client";
import { salesOrder, salesOrderLine, variant } from "@/server/db/schema";
import { HttpError } from "@/server/errors";

/**
 * Sales for any range up to a year, aggregated in the database (placed app orders only; cancelled ones are
 * excluded, deleted ones no longer exist). Store and Grab at menu price — the screen applies the Grab commission.
 */
export async function analyticsForRange(from: string, to: string) {
  const days = datesBetween(from, to).length;
  if (days === 0 || days > MAX_ANALYTICS_DAYS) throw new HttpError(400, `Pick a range of 1–${MAX_ANALYTICS_DAYS} days`);
  const where = and(eq(salesOrder.source, "app"), eq(salesOrder.status, "placed"), gte(salesOrder.businessDate, from), lte(salesOrder.businessDate, to));
  const hour = sql<number>`extract(hour from ${salesOrder.createdAt} at time zone 'Asia/Manila')::int`;

  const [rows, items] = await Promise.all([
    db
      .select({
        date: salesOrder.businessDate,
        hour,
        channel: salesOrder.channel,
        orders: sql<number>`count(*)::int`,
        salesCents: sql<number>`coalesce(sum(${salesOrder.subtotalCents}), 0)::int`,
      })
      .from(salesOrder)
      .where(where)
      .groupBy(salesOrder.businessDate, hour, salesOrder.channel),
    db
      .select({
        name: sql<string>`coalesce(${variant.displayName}, ${salesOrderLine.rawName}, '?')`,
        qty: sql<number>`sum(${salesOrderLine.qty})::int`,
        salesCents: sql<number>`coalesce(sum(${salesOrderLine.lineTotalCents}), 0)::int`,
      })
      .from(salesOrderLine)
      .innerJoin(salesOrder, eq(salesOrder.id, salesOrderLine.orderId))
      .leftJoin(variant, eq(variant.productId, salesOrderLine.variantId))
      .where(where)
      .groupBy(sql`1`)
      .orderBy(desc(sql`2`), desc(sql`3`))
      .limit(15),
  ]);
  return { from, to, rows: rows as SalesRow[], items };
}
