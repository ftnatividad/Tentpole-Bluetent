"use client";

import { useEffect, useState } from "react";
import { printer, usePrinter } from "@/lib/print/printer-store";

/** Seconds without a printer before the prompt appears (gives the automatic reconnect a chance first). */
const GRACE_MS = 4000;
let dismissedThisLaunch = false;

/**
 * Big "Connect printer" prompt for the POS on the counter iPad (Bluefy). Bluefy cannot reconnect a printer by
 * itself after a restart, so at opening (or after the printer drops for a few seconds) staff get one obvious
 * button. Not shown on devices without Bluetooth (iPhones print through the iPad), in preview mode, or after
 * "Not now" until the app is opened again.
 */
export function ConnectPrinterPrompt() {
  const p = usePrinter();
  const [due, setDue] = useState(false);
  const [dismissed, setDismissed] = useState(dismissedThisLaunch);
  const missing = p.supported && !p.connected && p.label !== "preview";

  useEffect(() => {
    if (!missing) {
      const t = setTimeout(() => setDue(false), 0);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setDue(true), GRACE_MS);
    return () => clearTimeout(t);
  }, [missing]);

  if (!missing || !due || dismissed) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4">
      <div className="w-full max-w-md space-y-4 rounded-4xl bg-card p-6 text-center text-ink shadow-xl">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-danger-soft">
          <span className="h-4 w-4 rounded-full bg-danger" />
        </div>
        <h2 className="text-2xl font-bold">Printer not connected</h2>
        <p className="text-muted">Make sure the printer is on, then tap below and pick JP58H-UB.</p>
        {p.lastError && <p className="rounded-2xl bg-danger-soft p-3 text-sm text-danger">{p.lastError}</p>}
        <button onClick={() => printer.connect()} className="press h-16 w-full rounded-full bg-store text-xl font-bold text-white">
          Connect printer
        </button>
        <button
          onClick={() => {
            dismissedThisLaunch = true;
            setDismissed(true);
          }}
          className="press h-12 w-full rounded-full bg-sunken font-semibold text-ink"
        >
          Not now (orders save, receipts wait)
        </button>
      </div>
    </div>
  );
}
