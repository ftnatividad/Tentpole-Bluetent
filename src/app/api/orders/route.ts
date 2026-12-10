import { businessDateOf } from "@/lib/business-date";
import { handler } from "@/server/http";
import { createOrder, createOrderSchema, ordersForRange } from "@/server/orders";

/**
 * Transactions: today's orders (Manila business date) with totals. Staff see today only; past days, weeks,
 * months and years are in Back office → Analytics (/api/admin/analytics).
 */
export const GET = handler("staff", null, async () => {
  const today = businessDateOf(new Date());
  return ordersForRange(today, today);
});

/** Save an order (idempotent on id) and queue its receipt. */
export const POST = handler("staff", createOrderSchema, async (body) => createOrder(body));
