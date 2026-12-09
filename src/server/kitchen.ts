import "server-only";
import { eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { businessDateOf, manilaInstant } from "@/lib/business-date";
import { buildBoard, tickTarget, type KitchenBoard, type KitchenComponentDef, type KitchenOrderInput } from "@/lib/kitchen";
import { db } from "@/server/db/client";
import { kitchenComponent, kitchenProgress, menuItem, variant, variantKitchenComponent } from "@/server/db/schema";
import { HttpError } from "@/server/errors";
import { ordersForDate } from "@/server/orders";
import type { Executor } from "@/server/print/queue";

const DRINK_CATEGORY = "beverages";

/** Today's open orders broken down into what the cook makes (DECISIONS §3). */
export async function loadKitchen(now: Date = new Date(), exec: Executor = db): Promise<KitchenBoard> {
  const today = businessDateOf(now);
  const [{ orders }, comps, mapping, drinks] = await Promise.all([
    ordersForDate(today),
    exec.select().from(kitchenComponent).where(eq(kitchenComponent.active, true)),
    exec.select().from(variantKitchenComponent),
    exec
      .select({ id: variant.productId })
      .from(variant)
      .innerJoin(menuItem, eq(menuItem.id, variant.menuItemId))
      .where(eq(menuItem.categoryId, DRINK_CATEGORY)),
  ]);
  const placed = orders.filter((o) => o.status === "placed");
  const drinkIds = new Set(drinks.map((d) => d.id));
  const perServing = new Map<string, { componentId: string; qty: number }[]>();
  for (const m of mapping) perServing.set(m.variantId, [...(perServing.get(m.variantId) ?? []), { componentId: m.componentId, qty: m.qty }]);

  const progress = new Map<string, Map<string, number>>();
  if (placed.length) {
    const rows = await exec.select().from(kitchenProgress).where(inArray(kitchenProgress.orderId, placed.map((o) => o.id)));
    for (const r of rows) progress.set(r.orderId, (progress.get(r.orderId) ?? new Map()).set(r.key, r.done));
  }

  const inputs: KitchenOrderInput[] = placed.map((o) => ({
    id: o.id,
    number: o.number,
    createdAt: o.createdAt,
    pickupAt: o.pickupTime ? manilaInstant(o.businessDate, o.pickupTime).toISOString() : null,
    time: o.time,
    pickupTime: o.pickupTime,
    channel: o.channel,
    grabRef: o.grabRef,
    lines: o.lines.map((l) => ({ variantId: l.variantId, name: l.name, qty: l.qty, isDrink: !!l.variantId && drinkIds.has(l.variantId) })),
  }));
  const defs: KitchenComponentDef[] = comps.map((c) => ({ id: c.id, name: c.name, sortOrder: c.sortOrder }));
  return buildBoard(inputs, defs, perServing, progress);
}

async function addDone(orderId: string, key: string, delta: number, exec: Executor) {
  await exec
    .insert(kitchenProgress)
    .values({ orderId, key, done: Math.max(0, delta) })
    .onConflictDoUpdate({
      target: [kitchenProgress.orderId, kitchenProgress.key],
      set: { done: sql`greatest(0, ${kitchenProgress.done} + ${delta})`, updatedAt: new Date() },
    });
}

export const kitchenActionSchema = z.discriminatedUnion("action", [
  /** One made and sent off: goes to the first order in the queue that still needs it. */
  z.object({ action: z.literal("tick"), key: z.string().min(1).max(40) }),
  /** Undo a tick on a specific order. */
  z.object({ action: z.literal("untick"), key: z.string().min(1).max(40), orderId: z.uuid() }),
  /** Mark everything on the screen as done. */
  z.object({ action: z.literal("clearAll") }),
]);

export async function runKitchenAction(a: z.infer<typeof kitchenActionSchema>, now: Date = new Date()) {
  let orderId: string | null = null;
  await db.transaction(async (tx) => {
    // One cook action at a time, so two quick taps never land on the same unit.
    await tx.execute(sql`select pg_advisory_xact_lock(4242)`);
    if (a.action === "untick") {
      await addDone(a.orderId, a.key, -1, tx);
      orderId = a.orderId;
      return;
    }
    const board = await loadKitchen(now, tx);
    if (a.action === "tick") {
      orderId = tickTarget(board, a.key);
      if (!orderId) throw new HttpError(409, "Nothing left to tick for that item.");
      await addDone(orderId, a.key, 1, tx);
      return;
    }
    for (const o of board.queue)
      for (const t of o.tasks)
        if (t.done < t.need)
          await tx
            .insert(kitchenProgress)
            .values({ orderId: o.id, key: t.key, done: t.need })
            .onConflictDoUpdate({ target: [kitchenProgress.orderId, kitchenProgress.key], set: { done: t.need, updatedAt: new Date() } });
  });
  return { orderId, board: await loadKitchen(now) };
}

