"use client";

import Link from "next/link";
import { printer, usePrinter } from "@/lib/print/printer-store";

/**
 * Printer status for the POS / Orders top bar.
 * On the Bluefy iPad it shows the connection and a one-tap Connect; elsewhere receipts print at that iPad.
 */
export function PrinterBadge() {
  const p = usePrinter();
  if (!p.supported) {
    return <span className="hidden text-sm opacity-80 sm:inline">Receipts print at the counter iPad</span>;
  }
  if (p.connected) {
    return (
      <Link href="/print-agent" className="flex items-center gap-2 rounded-full bg-white/15 px-3 py-2 text-sm font-semibold">
        <span className="h-3 w-3 rounded-full bg-green-400" /> Printer ready
      </Link>
    );
  }
  if (p.hasTarget) {
    return (
      <button onClick={() => printer.connect()} className="flex items-center gap-2 rounded-full bg-amber-400 px-3 py-2 text-sm font-bold text-slate-900">
        <span className="h-3 w-3 animate-pulse rounded-full bg-red-600" /> Reconnecting… tap to pick printer
      </button>
    );
  }
  return (
    <button onClick={() => printer.connect()} className="flex items-center gap-2 rounded-full bg-red-600 px-4 py-2 text-sm font-bold text-white">
      <span className="h-3 w-3 rounded-full bg-white" /> Connect printer
    </button>
  );
}
