import { formatDailyNumber } from "./business-date";
import { sumCents, type Cents } from "./money";
import type { Channel } from "./pricing";
import type { ReceiptModel, ServiceType } from "./receipt/model";

/** An order as the POS, Orders screen and receipts see it (shared by server and client). */
export interface OrderView {
  id: string;
  dailyNumber: number;
  /** "007" */
  number: string;
  businessDate: string;
  createdAt: string;
  /** Manila "HH:MM" the order was saved. */
  time: string;
  channel: Channel;
  grabRef: string | null;
  /** Store orders: Dine-in / Take-out if the cashier ticked one. */
  service: ServiceType | null;
  status: "placed" | "voided";
  voidReason: string | null;
  /** Manila "HH:MM" pre-order pick-up time. */
  pickupTime: string | null;
  subtotalCents: Cents;
  /** What the store nets: Store = subtotal; Grab = sum of net unit prices. */
  netCents: Cents;
  expectedSettlementDate: string | null;
  lines: { lineNo: number; variantId: string | null; name: string; qty: number; unitPriceCents: Cents; lineTotalCents: Cents }[];
  /** Latest print job for this order. */
  print: { status: "queued" | "claimed" | "done" | "failed"; error: string | null } | null;
}

/** The one void reason kept on record. A cancelled order stays (struck out) and leaves the totals. */
export const CANCELLED_REASON = "Customer cancelled";

export function orderReceipt(o: OrderView, settings: { header: string[]; footer: string[] }, isReprint: boolean): ReceiptModel {
  return {
    header: settings.header,
    footer: settings.footer,
    showLogo: true,
    channel: o.channel,
    grabRef: o.grabRef,
    service: o.channel === "store" ? o.service : null,
    orderNumber: formatDailyNumber(o.dailyNumber),
    date: o.businessDate,
    time: o.time,
    pickupTime: o.pickupTime,
    lines: o.lines.map((l) => ({ qty: l.qty, name: l.name, lineTotalCents: l.lineTotalCents })),
    totalCents: o.subtotalCents,
    isReprint,
    isTest: false,
  };
}

/**
 * Display-only Grab commission for the Transactions screen (owner, 2026-12): Grab sales are shown minus 23%
 * so the figure is roughly what reaches the business. Never stored; orders keep their menu prices.
 */
export const GRAB_COMMISSION_PCT = 23;

export function afterGrabCommission(grabSalesCents: Cents): Cents {
  return Math.round((grabSalesCents * (100 - GRAB_COMMISSION_PCT)) / 100);
}

export interface DayTotals {
  date: string;
  orders: number;
  salesCents: Cents;
  storeCents: Cents;
  grabCents: Cents;
}

/** Per-day totals (placed orders only) for every date from..to, including days with no sales. */
export function dailyTotals(orders: readonly OrderView[], dates: readonly string[]): DayTotals[] {
  const byDate = new Map(dates.map((date) => [date, { date, orders: 0, salesCents: 0, storeCents: 0, grabCents: 0 }]));
  for (const o of orders) {
    const t = byDate.get(o.businessDate);
    if (!t || o.status !== "placed") continue;
    t.orders += 1;
    t.salesCents += o.subtotalCents;
    if (o.channel === "grab") t.grabCents += o.subtotalCents;
    else t.storeCents += o.subtotalCents;
  }
  return [...byDate.values()];
}

export interface ChannelTotals {
  orders: number;
  salesCents: Cents;
  netCents: Cents;
}

export interface DaySummary {
  orders: number;
  salesCents: Cents;
  netCents: Cents;
  averageCents: Cents;
  voided: number;
  store: ChannelTotals;
  grab: ChannelTotals;
  items: { name: string; qty: number; salesCents: Cents }[];
}

/** End-of-day totals. Voided orders are counted separately and excluded from every total (DECISIONS §2.11). */
export function summarizeDay(orders: readonly OrderView[]): DaySummary {
  const placed = orders.filter((o) => o.status === "placed");
  const channel = (c: Channel): ChannelTotals => {
    const os = placed.filter((o) => o.channel === c);
    return { orders: os.length, salesCents: sumCents(os.map((o) => o.subtotalCents)), netCents: sumCents(os.map((o) => o.netCents)) };
  };
  const items = new Map<string, { name: string; qty: number; salesCents: Cents }>();
  for (const o of placed) {
    for (const l of o.lines) {
      const key = l.variantId ?? l.name;
      const cur = items.get(key) ?? { name: l.name, qty: 0, salesCents: 0 };
      cur.qty += l.qty;
      cur.salesCents += l.lineTotalCents;
      items.set(key, cur);
    }
  }
  const salesCents = sumCents(placed.map((o) => o.subtotalCents));
  return {
    orders: placed.length,
    salesCents,
    netCents: sumCents(placed.map((o) => o.netCents)),
    // Display-only average, rounded to the centavo.
    averageCents: placed.length ? Math.round(salesCents / placed.length) : 0,
    voided: orders.length - placed.length,
    store: channel("store"),
    grab: channel("grab"),
    items: [...items.values()].sort((a, b) => b.qty - a.qty || b.salesCents - a.salesCents || a.name.localeCompare(b.name)),
  };
}
