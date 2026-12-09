import { businessDateOf, parseIsoDate } from "@/lib/business-date";
import { HttpError, handler } from "@/server/http";
import { createOrder, createOrderSchema, ordersForRange } from "@/server/orders";

/**
 * Transactions for a business-date range: ?from=YYYY-MM-DD&to=YYYY-MM-DD (max 31 days), or ?date= for one day
 * (default: today in Manila). One day includes the order list; longer ranges return totals per day.
 */
export const GET = handler("staff", null, async (_body, req) => {
  const sp = new URL(req.url).searchParams;
  const date = sp.get("date") ?? businessDateOf(new Date());
  const from = sp.get("from") ?? date;
  const to = sp.get("to") ?? from;
  try {
    parseIsoDate(from);
    parseIsoDate(to);
  } catch {
    throw new HttpError(400, "Invalid date");
  }
  return ordersForRange(from, to);
});

/** Save an order (idempotent on id) and queue its receipt. */
export const POST = handler("staff", createOrderSchema, async (body) => createOrder(body));
