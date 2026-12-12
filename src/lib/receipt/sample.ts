import type { ReceiptModel } from "./model";

/** Test receipt for the printing spike: Grab order with long names to check wrapping and alignment. */
export function sampleReceipt(opts: { grab: boolean; date: string; time: string; header: string[]; footer: string[] }): ReceiptModel {
  return {
    header: opts.header,
    footer: opts.footer,
    showLogo: true,
    channel: opts.grab ? "grab" : "store",
    grabRef: opts.grab ? "GF-128" : null,
    service: opts.grab ? null : "take_out",
    orderNumber: "007",
    date: opts.date,
    time: opts.time,
    pickupTime: opts.grab ? null : "15:30",
    lines: opts.grab
      ? [
          { qty: 2, name: "Quadruple Chili Bacon Burger", lineTotalCents: 130000 },
          { qty: 1, name: "Box of Fries with Chili & Bacon", lineTotalCents: 24500 },
          { qty: 3, name: "Iced Spanish Latte", lineTotalCents: 39000 },
        ]
      : [
          { qty: 1, name: "Triple Burger Fries", lineTotalCents: 19500 },
          { qty: 2, name: "Mango Shake", lineTotalCents: 17000 },
          { qty: 1, name: "8oz Americano", lineTotalCents: 6000 },
        ],
    totalCents: opts.grab ? 193500 : 42500,
    isReprint: false,
    isTest: true,
  };
}
