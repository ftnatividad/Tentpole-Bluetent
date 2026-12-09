import { z } from "zod";
import { handler } from "@/server/http";
import { deleteOrder } from "@/server/orders";

/** Removes an order entered by mistake (duplicate, wrong, test) completely. Cannot be undone. */
export const POST = handler("staff", z.object({ id: z.uuid() }), async (body) => {
  await deleteOrder(body.id);
  return { ok: true };
});
