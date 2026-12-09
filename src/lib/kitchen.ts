/**
 * Kitchen screen logic (cook only, DECISIONS §3): every open order is broken down into what the cook makes —
 * kitchen components (Patty, Bacon, Fries, …) and drinks — and the cook ticks them off one at a time.
 * A tick always goes to the first order in the queue that still needs that thing (FCFS, pre-orders by pick-up).
 * Pure functions; shared by the server (ticking) and the screen.
 */

export const DRINK_PREFIX = "drink:";
/** A pre-order joins the queue this long before its pick-up time. */
export const PREORDER_LEAD_MS = 20 * 60_000;

export interface KitchenComponentDef {
  id: string;
  name: string;
  sortOrder: number;
}

export interface KitchenOrderInput {
  id: string;
  number: string;
  /** ISO timestamps. */
  createdAt: string;
  pickupAt: string | null;
  time: string;
  pickupTime: string | null;
  channel: "store" | "grab";
  grabRef: string | null;
  lines: { variantId: string | null; name: string; qty: number; isDrink: boolean }[];
}

export interface KitchenTask {
  key: string;
  label: string;
  need: number;
  done: number;
}

export interface KitchenOrder {
  id: string;
  number: string;
  time: string;
  pickupTime: string | null;
  channel: "store" | "grab";
  grabRef: string | null;
  /** Milliseconds: when this order should be started (queue position). */
  startAt: number;
  tasks: KitchenTask[];
  remaining: number;
}

export interface KitchenTotal {
  key: string;
  label: string;
  remaining: number;
  isDrink: boolean;
}

export interface KitchenBoard {
  /** Open orders (something left to make), in queue order. */
  queue: KitchenOrder[];
  /** What is left to make across the queue: components in their set order, then drinks. Only non-zero. */
  totals: KitchenTotal[];
}

/** Queue position: pre-orders by pick-up time minus the lead, everything else by when it was saved. */
export function startAt(o: { createdAt: string; pickupAt: string | null }): number {
  const created = Date.parse(o.createdAt);
  if (!o.pickupAt) return created;
  return Date.parse(o.pickupAt) - PREORDER_LEAD_MS;
}

/** What one order needs from the cook, by key. */
export function orderNeeds(
  lines: KitchenOrderInput["lines"],
  perServing: Map<string, { componentId: string; qty: number }[]>,
): Map<string, { label: string; need: number }> {
  const out = new Map<string, { label: string; need: number }>();
  const add = (key: string, label: string, n: number) => {
    const cur = out.get(key);
    out.set(key, { label: cur?.label ?? label, need: (cur?.need ?? 0) + n });
  };
  for (const l of lines) {
    if (!l.variantId || l.qty <= 0) continue;
    if (l.isDrink) add(DRINK_PREFIX + l.variantId, l.name, l.qty);
    for (const c of perServing.get(l.variantId) ?? []) add(c.componentId, c.componentId, c.qty * l.qty);
  }
  return out;
}

export function buildBoard(
  orders: KitchenOrderInput[],
  components: KitchenComponentDef[],
  perServing: Map<string, { componentId: string; qty: number }[]>,
  progress: Map<string, Map<string, number>>,
): KitchenBoard {
  const compName = new Map(components.map((c) => [c.id, c.name]));
  const compOrder = new Map(components.map((c) => [c.id, c.sortOrder]));
  const rank = (key: string) => (key.startsWith(DRINK_PREFIX) ? 1e6 : (compOrder.get(key) ?? 1e5));

  const queue: KitchenOrder[] = [];
  for (const o of orders) {
    const done = progress.get(o.id) ?? new Map<string, number>();
    const tasks: KitchenTask[] = [];
    for (const [key, { label, need }] of orderNeeds(o.lines, perServing)) {
      if (!key.startsWith(DRINK_PREFIX) && !compName.has(key)) continue; // component switched off
      tasks.push({ key, label: compName.get(key) ?? label, need, done: Math.min(need, done.get(key) ?? 0) });
    }
    tasks.sort((a, b) => rank(a.key) - rank(b.key) || a.label.localeCompare(b.label));
    const remaining = tasks.reduce((n, t) => n + t.need - t.done, 0);
    if (remaining > 0)
      queue.push({
        id: o.id,
        number: o.number,
        time: o.time,
        pickupTime: o.pickupTime,
        channel: o.channel,
        grabRef: o.grabRef,
        startAt: startAt(o),
        tasks,
        remaining,
      });
  }
  queue.sort((a, b) => a.startAt - b.startAt || a.number.localeCompare(b.number));

  const totals = new Map<string, KitchenTotal>();
  for (const o of queue)
    for (const t of o.tasks) {
      const left = t.need - t.done;
      if (left <= 0) continue;
      const cur = totals.get(t.key);
      if (cur) cur.remaining += left;
      else totals.set(t.key, { key: t.key, label: t.label, remaining: left, isDrink: t.key.startsWith(DRINK_PREFIX) });
    }
  return {
    queue,
    totals: [...totals.values()].sort((a, b) => rank(a.key) - rank(b.key) || a.label.localeCompare(b.label)),
  };
}

/** The order a tick of `key` goes to: the first in the queue that still needs it. */
export function tickTarget(board: KitchenBoard, key: string): string | null {
  for (const o of board.queue) {
    const t = o.tasks.find((x) => x.key === key);
    if (t && t.done < t.need) return o.id;
  }
  return null;
}
