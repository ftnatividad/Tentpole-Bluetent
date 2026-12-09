"use client";

import Link from "next/link";
import { printer, usePrinter } from "@/lib/print/printer-store";

/**
 * Printer status for the POS / Transactions top bar.
 * On the Bluefy iPad it shows the connection and a one-tap Connect; elsewhere receipts print at that iPad.
 * Always a light pill: only the small dot carries the status colour, so red stays a small accent.
 */
export function PrinterBadge() {
  const p = usePrinter();
  if (!p.supported) {
    return <span className="hidden text-sm opacity-80 sm:inline">Receipts print at the counter iPad</span>;
  }
  const pill = "press flex h-12 items-center gap-2 rounded-full bg-card px-4 text-sm font-semibold text-ink";
  if (p.connected) {
    return (
      <Link href="/print-agent" className={pill}>
        <span className="h-3 w-3 rounded-full bg-ok" /> Printer ready
      </Link>
    );
  }
  if (p.hasTarget) {
    return (
      <button onClick={() => printer.connect()} className={pill}>
        <span className="h-3 w-3 animate-pulse rounded-full bg-warn" /> Reconnecting… tap to pick printer
      </button>
    );
  }
  return (
    <button onClick={() => printer.connect()} className={pill}>
      <span className="h-3 w-3 rounded-full bg-danger" /> Connect printer
    </button>
  );
}
