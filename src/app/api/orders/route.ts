import { businessDateOf, parseIsoDate } from "@/lib/business-date";
import { HttpError, handler } from "@/server/http";
import { createOrder, createOrderSchema, ordersForDate } from "@/server/orders";

/** Orders + end-of-day summary for ?date=YYYY-MM-DD (default: today in Manila). */
export const GET = handler("staff", null, async (_body, req) => {
  const date = new URL(req.url).searchParams.get("date") ?? businessDateOf(new Date());
  try {
    parseIsoDate(date);
  } catch {
    throw new HttpError(400, "Invalid date");
  }
  return ordersForDate(date);
});

/** Save an order (idempotent on id) and queue its receipt. */
export const POST = handler("staff", createOrderSchema, async (body) => createOrder(body));
