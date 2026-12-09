"use client";

import { useEffect, useSyncExternalStore } from "react";
import { startAgent } from "./agent";
import { PreviewTransport } from "./transports/preview";
import type { PrintTransport } from "./transports/types";
import { DEFAULT_BLE_OPTIONS, WebBluetoothTransport, webBluetoothAvailable, type BleOptions } from "./transports/web-bluetooth";

/**
 * One printer connection per browser tab, kept in module state so it survives moving between
 * POS, Orders and Printer pages (client-side navigation). A full page reload or closing Bluefy ends it.
 *
 * The print agent loop runs whenever a transport is set: it claims queued jobs and prints them.
 * Every device may run it, but only devices with a printer connection (the Bluefy iPad) do.
 */
export interface PrinterState {
  supported: boolean;
  /** A printer (or preview) is chosen, connected or not. */
  hasTarget: boolean;
  connected: boolean;
  label: string | null;
  status: string;
  lastError: string | null;
  diag: string | null;
  /** Bumps on every printed/failed job so job lists can refresh. */
  jobsVersion: number;
  opts: BleOptions;
}

const OPTS_KEY = "bt.bleOptions";
const DEVICE_KEY = "bt.printerDeviceId";
/** Retry delays while the printer is unreachable: quick at first, then every 20 s. */
const RECONNECT_DELAYS_MS = [3000, 5000, 10_000, 20_000];

function loadOpts(): BleOptions {
  try {
    return { ...DEFAULT_BLE_OPTIONS, ...JSON.parse(localStorage.getItem(OPTS_KEY) ?? "{}") };
  } catch {
    return DEFAULT_BLE_OPTIONS;
  }
}

const SERVER_STATE: PrinterState = {
  supported: false,
  hasTarget: false,
  connected: false,
  label: null,
  status: "Not connected",
  lastError: null,
  diag: null,
  jobsVersion: 0,
  opts: DEFAULT_BLE_OPTIONS,
};

let state: PrinterState | null = null;
let transport: PrintTransport | null = null;
let stopAgent: (() => void) | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnecting = false;
let autoTried = false;
const listeners = new Set<() => void>();

function current(): PrinterState {
  if (!state) state = { ...SERVER_STATE, supported: webBluetoothAvailable(), opts: loadOpts() };
  return state;
}

function set(patch: Partial<PrinterState>) {
  state = { ...current(), ...patch };
  for (const l of listeners) l();
}

function describe(t: WebBluetoothTransport): string | null {
  const d = t.diagnostics;
  return d ? `${d.deviceName} · service ${d.service} · characteristic ${d.characteristic} · ${d.withoutResponse ? "write without response" : "write with response"}` : null;
}

function ensureAgent() {
  if (stopAgent) return;
  stopAgent = startAgent(() => transport, {
    onStatus: (status) => {
      if (transport?.isConnected()) set({ status });
    },
    onPrinted: () => set({ lastError: null, jobsVersion: current().jobsVersion + 1 }),
    onError: (_id, msg) => set({ lastError: msg, jobsVersion: current().jobsVersion + 1 }),
  });
}

function stopReconnect() {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = null;
  reconnecting = false;
}

/**
 * Keeps trying the chosen printer (switched off, out of range, Bluefy just reopened). One attempt at a time;
 * each attempt that times out is cancelled before the next, and the wait grows to 20 s.
 */
function startReconnect() {
  if (reconnecting || !(transport instanceof WebBluetoothTransport)) return;
  const t = transport;
  reconnecting = true;
  let n = 0;
  const attempt = async () => {
    reconnectTimer = null;
    if (!reconnecting || transport !== t) return;
    try {
      await t.connect();
      if (transport !== t) return;
      stopReconnect();
      set({ connected: true, status: "Ready — waiting for orders", diag: describe(t), lastError: null });
    } catch {
      if (!reconnecting || transport !== t) return;
      set({ connected: false, status: "Printer not reachable — retrying… (or tap Connect printer)" });
      reconnectTimer = setTimeout(attempt, RECONNECT_DELAYS_MS[Math.min(n++, RECONNECT_DELAYS_MS.length - 1)]);
    }
  };
  void attempt();
}

function onBleDisconnect() {
  set({ connected: false, status: "Printer disconnected — retrying…" });
  startReconnect();
}

function adoptBle(t: WebBluetoothTransport) {
  stopReconnect();
  // Same physical printer (e.g. picked again after Bluefy reopened): hand the link over, never drop it.
  if (transport instanceof WebBluetoothTransport && transport.deviceId === t.deviceId) transport.detach();
  else transport?.disconnect();
  transport = t;
  localStorage.setItem(DEVICE_KEY, t.deviceId);
  set({ hasTarget: true, label: t.target });
  ensureAgent();
}

export const printer = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  getSnapshot: current,
  getServerSnapshot: () => SERVER_STATE,

  /** Opens the Bluetooth picker. Must run from a tap. */
  async connect() {
    set({ lastError: null });
    // Pause background retries so they cannot interfere with the picker's connection.
    stopReconnect();
    try {
      const t = await WebBluetoothTransport.pick(current().opts, onBleDisconnect);
      adoptBle(t);
      set({ connected: true, status: "Ready — waiting for orders", diag: describe(t) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!/cancel/i.test(msg)) set({ lastError: msg });
      if (transport instanceof WebBluetoothTransport && !transport.isConnected()) startReconnect();
    }
  },

  /** Forgets the current printer completely (use when it is stuck), then Connect printer starts fresh. */
  reset() {
    stopReconnect();
    transport?.disconnect();
    transport = null;
    localStorage.removeItem(DEVICE_KEY);
    set({ hasTarget: false, connected: false, label: null, diag: null, lastError: null, status: "Not connected" });
  },

  /** Reconnects to the printer used last time without the picker, where the browser allows it. */
  async autoConnect() {
    if (autoTried || transport || !current().supported) return;
    autoTried = true;
    const devices = await WebBluetoothTransport.rememberedDevices();
    const wanted = localStorage.getItem(DEVICE_KEY);
    const device = devices.find((d) => d.id === wanted) ?? devices.find((d) => d.name?.startsWith("JP"));
    if (!device || transport) return;
    adoptBle(WebBluetoothTransport.fromDevice(device, current().opts, onBleDisconnect));
    set({ connected: false, status: "Reconnecting to the printer…" });
    startReconnect();
  },

  selectPreview() {
    transport?.disconnect();
    stopReconnect();
    transport = new PreviewTransport();
    set({ hasTarget: true, connected: true, label: "preview", diag: null, lastError: null, status: "Ready (preview only — nothing will print)" });
    ensureAgent();
  },

  saveOptions(opts: BleOptions) {
    localStorage.setItem(OPTS_KEY, JSON.stringify(opts));
    if (transport instanceof WebBluetoothTransport) transport.setOptions(opts);
    set({ opts });
  },

  clearError() {
    set({ lastError: null });
  },

  /** Lets job lists refresh right away after a staff action. */
  bumpJobs() {
    set({ jobsVersion: current().jobsVersion + 1 });
  },
};

/** Subscribes to the printer state; on Bluetooth-capable browsers, tries to reconnect the remembered printer. */
export function usePrinter(): PrinterState {
  const s = useSyncExternalStore(printer.subscribe, printer.getSnapshot, printer.getServerSnapshot);
  useEffect(() => {
    void printer.autoConnect();
  }, []);
  return s;
}

