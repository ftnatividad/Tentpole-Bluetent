import "server-only";
import { and, desc, eq, gte, inArray, lte, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { businessDateOf, datesBetween, formatDailyNumber, manilaClock, manilaInstant } from "@/lib/business-date";
import { mergeLines } from "@/lib/cart";
import { dailyTotals, orderReceipt, summarizeDay, type OrderView } from "@/lib/orders";
import { normalizeGrabRef, priceCart } from "@/lib/pricing";
import type { ServiceType } from "@/lib/receipt/model";
import { expectedGrabSettlementDate } from "@/lib/settlement";
import { db } from "@/server/db/client";
import { dailyCounter, printJob, salesOrder, salesOrderLine, variant } from "@/server/db/schema";
import { HttpError } from "@/server/errors";
import { loadPosMenu } from "@/server/menu";
import { enqueueReceipt, receiptSettings, type Executor } from "@/server/print/queue";

export const createOrderSchema = z.object({
  /** Client-generated idempotency key: re-sending the same id never creates a second order. */
  id: z.uuid(),
  channel: z.enum(["store", "grab"]),
  grabRef: z.string().max(20).nullish(),
  /** Store orders: optional Dine-in / Take-out (printed big on the receipt). Ignored for Grab. */
  service: z.enum(["dine_in", "take_out"]).nullish(),
  /** Manila "HH:MM" pick-up time (pre-orders), today. */
  pickupTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullish(),
  lines: z
    .array(z.object({ variantId: z.string().min(1).max(20), qty: z.number().int().min(1).max(99) }))
    .min(1)
    .max(50),
  /** Total the cashier saw; if the server's price differs (price changed meanwhile) the save is refused. */
  expectedSubtotalCents: z.number().int().nonnegative(),
  /** Store orders can be saved without a receipt (the "Save" button). Grab orders always print. */
  print: z.boolean().default(true),
});
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

class AlreadyExists extends Error {}

/** Saves an order and queues its receipt in one transaction. Idempotent on input.id. */
export async function createOrder(input: CreateOrderInput, now: Date = new Date()): Promise<{ created: boolean; order: OrderView }> {
  const existing = await getOrder(input.id);
  if (existing) return { created: false, order: existing };

  const { book, names } = await loadPosMenu(now);
  const lines = mergeLines(input.lines);
  const priced = priceCart(lines, input.channel, book);
  if (priced.unavailable.length) {
    const what = priced.unavailable.map((id) => names.get(id) ?? id).join(", ");
    throw new HttpError(422, input.channel === "grab" ? `Not sold on Grab: ${what}` : `Not available: ${what}`, "UNAVAILABLE");
  }
  if (priced.subtotalCents !== input.expectedSubtotalCents) {
    throw new HttpError(409, "Prices have changed. The menu was refreshed — check the total and save again.", "PRICE_CHANGED");
  }
  let grabRef: string | null = null;
  if (input.channel === "grab") {
    grabRef = normalizeGrabRef(input.grabRef ?? "");
    if (!grabRef) throw new HttpError(422, "Enter the Grab booking number (digits after GF-).", "GRAB_REF");
  }

  const businessDate = businessDateOf(now);
  const settings = await receiptSettings();
  let created = true;
  try {
    await db.transaction(async (tx) => {
      await insertOrder(tx, {
        id: input.id,
        businessDate,
        now,
        channel: input.channel,
        grabRef,
        service: input.channel === "store" ? (input.service ?? null) : null,
        pickupAt: input.pickupTime ? manilaInstant(businessDate, input.pickupTime) : null,
        subtotalCents: priced.subtotalCents,
        lines: priced.lines.map((l) => ({ ...l, name: names.get(l.variantId) ?? l.variantId })),
        settings,
        print: input.channel === "grab" || input.print,
      });
    });
  } catch (err) {
    if (!(err instanceof AlreadyExists)) throw err;
    created = false; // a concurrent retry of the same order saved first
  }
  const order = await getOrder(input.id);
  if (!order) throw new Error("Order vanished after insert");
  return { created, order };
}

export interface NewOrder {
  id: string;
  businessDate: string;
  now: Date;
  channel: "store" | "grab";
  grabRef: string | null;
  service?: ServiceType | null;
  pickupAt: Date | null;
  subtotalCents: number;
  lines: { variantId: string; name: string; qty: number; unitPriceCents: number; netUnitPriceCents: number; lineTotalCents: number }[];
  settings: { header: string[]; footer: string[] };
  /** Queue the receipt (default true). */
  print?: boolean;
}

/** Inside a transaction: next daily number, order, lines, receipt job. Throws AlreadyExists if a concurrent save won. */
export async function insertOrder(tx: Executor, o: NewOrder): Promise<number> {
  const [counter] = await tx
    .insert(dailyCounter)
    .values({ businessDate: o.businessDate, lastNumber: 1 })
    .onConflictDoUpdate({ target: dailyCounter.businessDate, set: { lastNumber: sql`${dailyCounter.lastNumber} + 1` } })
    .returning({ n: dailyCounter.lastNumber });
  const dailyNumber = counter.n;

  const inserted = await tx
    .insert(salesOrder)
    .values({
      id: o.id,
      source: "app",
      businessDate: o.businessDate,
      dailyNumber,
      channel: o.channel,
      grabRef: o.grabRef,
      service: o.service ?? null,
      pickupAt: o.pickupAt,
      subtotalCents: o.subtotalCents,
      expectedSettlementDate: o.channel === "grab" ? expectedGrabSettlementDate(o.businessDate) : null,
      createdAt: o.now,
    })
    .onConflictDoNothing({ target: salesOrder.id })
    .returning({ id: salesOrder.id });
  if (inserted.length === 0) throw new AlreadyExists(); // rolls back the counter increment

  await tx.insert(salesOrderLine).values(
    o.lines.map((l, i) => ({
      orderId: o.id,
      lineNo: i + 1,
      variantId: l.variantId,
      qty: l.qty,
      unitPriceCents: l.unitPriceCents,
      netUnitPriceCents: l.netUnitPriceCents,
      lineTotalCents: l.lineTotalCents,
    })),
  );

  const view: OrderView = {
    id: o.id,
    dailyNumber,
    number: formatDailyNumber(dailyNumber),
    businessDate: o.businessDate,
    createdAt: o.now.toISOString(),
    time: manilaClock(o.now),
    channel: o.channel,
    grabRef: o.grabRef,
    service: o.service ?? null,
    status: "placed",
    voidReason: null,
    pickupTime: o.pickupAt ? manilaClock(o.pickupAt) : null,
    subtotalCents: o.subtotalCents,
    netCents: 0,
    expectedSettlementDate: null,
    lines: o.lines.map((l, i) => ({ lineNo: i + 1, variantId: l.variantId, name: l.name, qty: l.qty, unitPriceCents: l.unitPriceCents, lineTotalCents: l.lineTotalCents })),
    print: null,
  };
  if (o.print !== false) await enqueueReceipt(orderReceipt(view, o.settings, false), "receipt", o.id, tx);
  return dailyNumber;
}

/** Orders (app-made) for the given ids or business date, with lines and latest print status. */
async function loadOrders(where: SQL, exec: Executor = db): Promise<OrderView[]> {
  const orders = await exec.select().from(salesOrder).where(and(where, eq(salesOrder.source, "app"))).orderBy(desc(salesOrder.createdAt));
  if (orders.length === 0) return [];
  const ids = orders.map((o) => o.id);
  const [lines, jobs] = await Promise.all([
    exec
      .select({ line: salesOrderLine, name: variant.displayName })
      .from(salesOrderLine)
      .leftJoin(variant, eq(variant.productId, salesOrderLine.variantId))
      .where(inArray(salesOrderLine.orderId, ids))
      .orderBy(salesOrderLine.orderId, salesOrderLine.lineNo),
    exec
      .select({ orderId: printJob.orderId, status: printJob.status, error: printJob.error, createdAt: printJob.createdAt })
      .from(printJob)
      .where(inArray(printJob.orderId, ids))
      .orderBy(desc(printJob.createdAt)),
  ]);
  return orders.map((o) => {
    const ls = lines.filter((l) => l.line.orderId === o.id);
    const job = jobs.find((j) => j.orderId === o.id);
    return {
      id: o.id,
      dailyNumber: o.dailyNumber!,
      number: formatDailyNumber(o.dailyNumber!),
      businessDate: o.businessDate,
      createdAt: o.createdAt.toISOString(),
      time: manilaClock(o.createdAt),
      channel: o.channel,
      grabRef: o.grabRef,
      service: (o.service as ServiceType | null) ?? null,
      status: o.status,
      voidReason: o.voidReason,
      pickupTime: o.pickupAt ? manilaClock(o.pickupAt) : null,
      subtotalCents: o.subtotalCents,
      netCents: ls.reduce((s, l) => s + (l.line.netUnitPriceCents ?? l.line.unitPriceCents ?? 0) * l.line.qty, 0),
      expectedSettlementDate: o.expectedSettlementDate,
      lines: ls.map((l) => ({
        lineNo: l.line.lineNo,
        variantId: l.line.variantId,
        name: l.name ?? l.line.rawName ?? l.line.variantId ?? "?",
        qty: l.line.qty,
        unitPriceCents: l.line.unitPriceCents ?? 0,
        lineTotalCents: l.line.lineTotalCents ?? 0,
      })),
      print: job ? { status: job.status, error: job.error } : null,
    };
  });
}

export async function getOrder(id: string, exec: Executor = db): Promise<OrderView | null> {
  return (await loadOrders(eq(salesOrder.id, id), exec))[0] ?? null;
}

export async function ordersForDate(businessDate: string) {
  const orders = await loadOrders(eq(salesOrder.businessDate, businessDate));
  return { businessDate, orders, summary: summarizeDay(orders) };
}

export const MAX_RANGE_DAYS = 31;

/**
 * Totals for a business-date range (a day, a week or a month). The order list is only returned for a single
 * day; longer ranges return the summary and per-day totals.
 */
export async function ordersForRange(from: string, to: string) {
  const dates = datesBetween(from, to);
  if (dates.length === 0 || dates.length > MAX_RANGE_DAYS) throw new HttpError(400, `Pick a range of 1–${MAX_RANGE_DAYS} days`);
  const orders = await loadOrders(and(gte(salesOrder.businessDate, from), lte(salesOrder.businessDate, to))!);
  return { from, to, orders: from === to ? orders : null, summary: summarizeDay(orders), days: dailyTotals(orders, dates) };
}

export async function voidOrder(id: string, reason: string): Promise<OrderView> {
  const r = reason.trim();
  if (!r) throw new HttpError(422, "A reason is required to void an order.", "VOID_REASON");
  const updated = await db
    .update(salesOrder)
    .set({ status: "voided", voidReason: r.slice(0, 200), voidedAt: new Date() })
    .where(and(eq(salesOrder.id, id), eq(salesOrder.status, "placed")))
    .returning({ id: salesOrder.id });
  const order = await getOrder(id);
  if (!order) throw new HttpError(404, "Order not found");
  if (updated.length === 0 && order.status !== "voided") throw new HttpError(409, "Order could not be voided");
  return order;
}

/**
 * Removes an order entered by mistake (duplicate, wrong items, test) from the database entirely:
 * its lines (cascade) and print jobs go with it. Its daily number is not reused.
 */
export async function deleteOrder(id: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(printJob).where(eq(printJob.orderId, id));
    const gone = await tx.delete(salesOrder).where(eq(salesOrder.id, id)).returning({ id: salesOrder.id });
    if (gone.length === 0) throw new HttpError(404, "Order not found (already removed?)");
  });
}

export async function reprintOrder(id: string) {
  const order = await getOrder(id);
  if (!order) throw new HttpError(404, "Order not found");
  const job = await enqueueReceipt(orderReceipt(order, await receiptSettings(), true), "reprint", id);
  return { job };
}
