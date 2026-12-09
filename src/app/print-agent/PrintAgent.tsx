"use client";

import { useCallback, useEffect, useState } from "react";
import { KeepAwake } from "@/components/KeepAwake";
import { ReceiptPreview } from "@/components/ReceiptPreview";
import { printer, usePrinter } from "@/lib/print/printer-store";
import { DEFAULT_BLE_OPTIONS } from "@/lib/print/transports/web-bluetooth";

interface JobRow {
  id: string;
  kind: string;
  status: "queued" | "claimed" | "done" | "failed";
  attempts: number;
  error: string | null;
  target: string | null;
  createdAt: string;
  printedAt: string | null;
  previewText: string;
}

const time = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "";

/** Client-only (loaded with ssr:false). The connection itself lives in printer-store and is shared with the POS. */
export function PrintAgent() {
  const p = usePrinter();
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [openJob, setOpenJob] = useState<string | null>(null);
  const [queueError, setQueueError] = useState<string | null>(null);

  const refreshJobs = useCallback(async () => {
    const res = await fetch("/api/print-jobs").catch(() => null);
    if (res?.ok) setJobs((await res.json()).jobs);
  }, []);

  useEffect(() => {
    const first = setTimeout(refreshJobs, 0);
    const t = setInterval(refreshJobs, 4000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [refreshJobs, p.jobsVersion]);

  async function testPrint(grab: boolean) {
    setQueueError(null);
    const res = await fetch("/api/print-jobs/test", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ grab }) });
    if (!res.ok) setQueueError(`Could not queue test print (${res.status})`);
    void refreshJobs();
  }

  async function jobAction(id: string, action: "retry" | "skip") {
    await fetch("/api/print-jobs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, action }) });
    void refreshJobs();
  }

  const opts = p.opts;
  const btn = "h-14 rounded-xl px-5 text-lg font-semibold disabled:opacity-40";
  const error = queueError ?? p.lastError;
  return (
    <div className="space-y-5">
      <KeepAwake />
      <section className="rounded-2xl bg-white p-5 shadow">
        <div className="mb-3 flex items-center gap-3">
          <span className={`inline-block h-4 w-4 rounded-full ${p.connected ? "bg-green-500" : p.hasTarget ? "bg-amber-500" : "bg-red-500"}`} />
          <span className="text-lg font-semibold">{p.status}</span>
        </div>
        {p.label && <p className="mb-1 text-sm text-slate-500">Target: {p.label}</p>}
        {p.diag && <p className="mb-3 break-all text-xs text-slate-400">{p.diag}</p>}
        {!p.supported && (
          <p className="mb-3 rounded-lg bg-amber-50 p-3 text-amber-800">
            This browser cannot use Bluetooth. On the counter iPad, open this page in the <b>Bluefy</b> browser (App Store) to print
            directly to the JP58H. Other devices can still send orders; they print there once the printer is connected.
          </p>
        )}
        {p.supported && (
          <p className="mb-3 text-sm text-slate-500">
            The POS page keeps this printer connection, so you can take orders on this iPad and receipts still print. If Bluefy was closed,
            tap Connect printer once.
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <button className={`${btn} bg-blue-900 text-white`} disabled={!p.supported} onClick={() => printer.connect()}>
            {p.label?.startsWith("ble:") ? "Reconnect / change printer" : "Connect printer"}
          </button>
          <button className={`${btn} border border-slate-300`} onClick={() => printer.selectPreview()}>
            Preview only
          </button>
          <button className={`${btn} bg-green-700 text-white`} onClick={() => testPrint(true)}>
            Test print (Grab)
          </button>
          <button className={`${btn} bg-green-700 text-white`} onClick={() => testPrint(false)}>
            Test print (Store)
          </button>
        </div>
        {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-red-700">{error}</p>}
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-slate-500">Bluetooth settings (if receipts come out garbled or cut off)</summary>
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <label>
              Chunk size{" "}
              <input
                type="number"
                min={20}
                max={512}
                value={opts.chunkSize}
                onChange={(e) => printer.saveOptions({ ...opts, chunkSize: Number(e.target.value) || DEFAULT_BLE_OPTIONS.chunkSize })}
                className="w-20 rounded border px-2 py-1"
              />
            </label>
            <label>
              Delay (ms){" "}
              <input
                type="number"
                min={0}
                max={500}
                value={opts.delayMs}
                onChange={(e) => printer.saveOptions({ ...opts, delayMs: Number(e.target.value) })}
                className="w-20 rounded border px-2 py-1"
              />
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={opts.acceptAllDevices} onChange={(e) => printer.saveOptions({ ...opts, acceptAllDevices: e.target.checked })} />
              Show all Bluetooth devices
            </label>
          </div>
        </details>
      </section>

      <section className="rounded-2xl bg-white p-5 shadow">
        <h2 className="mb-3 text-lg font-bold">Recent print jobs</h2>
        {jobs.length === 0 && <p className="text-slate-500">No print jobs yet.</p>}
        <ul className="divide-y">
          {jobs.map((j) => (
            <li key={j.id} className="py-2">
              <div className="flex items-center justify-between gap-2">
                <button className="flex-1 text-left" onClick={() => setOpenJob(openJob === j.id ? null : j.id)}>
                  <span className="font-mono text-sm">{time(j.createdAt)}</span> · {j.kind} ·{" "}
                  <span className={j.status === "done" ? "text-green-700" : j.status === "failed" ? "text-red-700" : "text-amber-700"}>{j.status}</span>
                  {j.attempts > 1 && <span className="text-slate-500"> · {j.attempts} tries</span>}
                  {j.error && j.status !== "done" && <span className="block text-xs text-red-600">{j.error}</span>}
                </button>
                {(j.status === "failed" || j.status === "done") && (
                  <button className="rounded-lg border px-3 py-2 text-sm" onClick={() => jobAction(j.id, "retry")}>
                    Print again
                  </button>
                )}
                {(j.status === "queued" || j.status === "claimed") && (
                  <button className="rounded-lg border px-3 py-2 text-sm" onClick={() => jobAction(j.id, "skip")}>
                    Skip
                  </button>
                )}
              </div>
              {openJob === j.id && <ReceiptPreview text={j.previewText} />}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
