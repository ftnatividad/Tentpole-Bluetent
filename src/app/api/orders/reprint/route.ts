import { z } from "zod";
import { handler } from "@/server/http";
import { reprintOrder } from "@/server/orders";

/** Queue another copy of an order's receipt (marked REPRINT). */
export const POST = handler("staff", z.object({ id: z.uuid() }), async (body) => reprintOrder(body.id));
