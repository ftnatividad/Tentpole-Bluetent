"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { KeepAwake } from "@/components/KeepAwake";
import { ReceiptPreview } from "@/components/ReceiptPreview";
import { startAgent } from "@/lib/print/agent";
import { PreviewTransport } from "@/lib/print/transports/preview";
import type { PrintTransport } from "@/lib/print/transports/types";
import { DEFAULT_BLE_OPTIONS, WebBluetoothTransport, webBluetoothAvailable, type BleOptions } from "@/lib/print/transports/web-bluetooth";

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

const OPTS_KEY = "bt.bleOptions";

function loadOpts(): BleOptions {
  try {
    return { ...DEFAULT_BLE_OPTIONS, ...JSON.parse(localStorage.getItem(OPTS_KEY) ?? "{}") };
  } catch {
    return DEFAULT_BLE_OPTIONS;
  }
}

const time = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "";

/** Client-only (loaded with ssr:false): reads navigator.bluetooth and localStorage on first render. */
export function PrintAgent() {
  const [bleSupported] = useState<boolean>(() => webBluetoothAvailable());
  const [opts, setOpts] = useState<BleOptions>(loadOpts);
  const [transportLabel, setTransportLabel] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState("Not connected");
  const [lastError, setLastError] = useState<string | null>(null);
  const [diag, setDiag] = useState<string | null>(null);
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [openJob, setOpenJob] = useState<string | null>(null);
  const transportRef = useRef<PrintTransport | null>(null);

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
  }, [refreshJobs]);

  // Agent loop runs while this page is open.
  useEffect(
    () =>
      startAgent(() => transportRef.current, {
        onStatus: setStatus,
        onPrinted: () => {
          setLastError(null);
          void refreshJobs();
        },
        onError: (_id, msg) => {
          setLastError(msg);
          void refreshJobs();
        },
      }),
    [refreshJobs],
  );

  // Auto-reconnect after the printer drops (switched off, out of range).
  useEffect(() => {
    if (connected || !(transportRef.current instanceof WebBluetoothTransport)) return;
    const t = transportRef.current;
    const timer = setInterval(async () => {
      try {
        await t.connect();
        setConnected(true);
        setStatus("Reconnected");
      } catch {
        setStatus("Printer disconnected — retrying…");
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [connected]);

  function saveOpts(next: BleOptions) {
    setOpts(next);
    localStorage.setItem(OPTS_KEY, JSON.stringify(next));
    if (transportRef.current instanceof WebBluetoothTransport) transportRef.current.setOptions(next);
  }

  async function connectBle() {
    setLastError(null);
    try {
      transportRef.current?.disconnect();
      const t = await WebBluetoothTransport.pick(opts, () => setConnected(false));
      transportRef.current = t;
      setTransportLabel(t.target);
      setConnected(true);
      setStatus("Ready — waiting for orders");
      const d = t.diagnostics;
      if (d) setDiag(`${d.deviceName} · service ${d.service} · characteristic ${d.characteristic} · ${d.withoutResponse ? "write without response" : "write with response"}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!/cancel/i.test(msg)) setLastError(msg);
    }
  }

  function usePreview() {
    transportRef.current?.disconnect();
    transportRef.current = new PreviewTransport();
    setTransportLabel("preview");
    setConnected(true);
    setDiag(null);
    setStatus("Ready (preview only — nothing will print)");
  }

  async function testPrint(grab: boolean) {
    setLastError(null);
    const res = await fetch("/api/print-jobs/test", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ grab }) });
    if (!res.ok) setLastError(`Could not queue test print (${res.status})`);
    void refreshJobs();
  }

  async function jobAction(id: string, action: "retry" | "skip") {
    await fetch("/api/print-jobs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, action }) });
    void refreshJobs();
  }

  const btn = "h-14 rounded-xl px-5 text-lg font-semibold disabled:opacity-40";
  return (
    <div className="space-y-5">
      <KeepAwake />
      <section className="rounded-2xl bg-white p-5 shadow">
        <div className="mb-3 flex items-center gap-3">
          <span className={`inline-block h-4 w-4 rounded-full ${connected ? "bg-green-500" : "bg-red-500"}`} />
          <span className="text-lg font-semibold">{status}</span>
        </div>
        {transportLabel && <p className="mb-1 text-sm text-slate-500">Target: {transportLabel}</p>}
        {diag && <p className="mb-3 break-all text-xs text-slate-400">{diag}</p>}
        {!bleSupported && (
          <p className="mb-3 rounded-lg bg-amber-50 p-3 text-amber-800">
            This browser cannot use Bluetooth. On the counter iPad, open this page in the <b>Bluefy</b> browser (App Store) to print
            directly to the JP58H. Other devices can still send orders; they print here once a Bluefy device is connected.
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <button className={`${btn} bg-blue-900 text-white`} disabled={!bleSupported} onClick={connectBle}>
            {connected && transportLabel?.startsWith("ble:") ? "Reconnect printer" : "Connect printer"}
          </button>
          <button className={`${btn} border border-slate-300`} onClick={usePreview}>
            Preview only
          </button>
          <button className={`${btn} bg-green-700 text-white`} onClick={() => testPrint(true)}>
            Test print (Grab)
          </button>
          <button className={`${btn} bg-green-700 text-white`} onClick={() => testPrint(false)}>
            Test print (Store)
          </button>
        </div>
        {lastError && <p className="mt-3 rounded-lg bg-red-50 p-3 text-red-700">{lastError}</p>}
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
                onChange={(e) => saveOpts({ ...opts, chunkSize: Number(e.target.value) || DEFAULT_BLE_OPTIONS.chunkSize })}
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
                onChange={(e) => saveOpts({ ...opts, delayMs: Number(e.target.value) })}
                className="w-20 rounded border px-2 py-1"
              />
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={opts.acceptAllDevices} onChange={(e) => saveOpts({ ...opts, acceptAllDevices: e.target.checked })} />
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
                  <span
                    className={
                      j.status === "done" ? "text-green-700" : j.status === "failed" ? "text-red-700" : "text-amber-700"
                    }
                  >
                    {j.status}
                  </span>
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
