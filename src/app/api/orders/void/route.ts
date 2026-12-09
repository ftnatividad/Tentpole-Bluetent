import { z } from "zod";
import { handler } from "@/server/http";
import { voidOrder } from "@/server/orders";

/** Void with a reason (the order is kept and excluded from totals). */
export const POST = handler("staff", z.object({ id: z.uuid(), reason: z.string().min(1).max(200) }), async (body) => ({
  order: await voidOrder(body.id, body.reason),
}));
