import type { PrintTransport } from "./types";

/**
 * Target A — direct BLE via Web Bluetooth (DECISIONS §1a).
 * iPadOS/iOS Safari has no Web Bluetooth, so on the iPad this page runs in a Web-Bluetooth browser (Bluefy).
 * Generic 58 mm BLE printers expose one of a handful of "serial over GATT" services; we try the known ones
 * and otherwise take the first writable characteristic we can find.
 */
export const KNOWN_PRINTER_SERVICES: BluetoothServiceUUID[] = [
  "000018f0-0000-1000-8000-00805f9b34fb", // char 00002af1 (most common on generic printers)
  "0000ff00-0000-1000-8000-00805f9b34fb", // char 0000ff02
  "0000ffe0-0000-1000-8000-00805f9b34fb", // char 0000ffe1 (HM-10 style)
  "49535343-fe7d-4ae5-8fa9-9fafd205e455", // ISSC transparent UART, char 49535343-8841-43f4-a8d4-ecbe34729bb3
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2", // char bef8d6c9-9c21-4c9e-b632-bd58c1009f9f
];

export interface BleOptions {
  /** Bytes per GATT write. Small = slow but safe; most printers accept 100–180. */
  chunkSize: number;
  /** Pause between writes so the printer's buffer keeps up (ms). */
  delayMs: number;
  /** Show every nearby BLE device instead of filtering by name/service. */
  acceptAllDevices: boolean;
}

export const DEFAULT_BLE_OPTIONS: BleOptions = { chunkSize: 100, delayMs: 20, acceptAllDevices: false };

export function webBluetoothAvailable(): boolean {
  return typeof navigator !== "undefined" && "bluetooth" in navigator && !!navigator.bluetooth;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface BleDiagnostics {
  deviceName: string;
  service: string;
  characteristic: string;
  withoutResponse: boolean;
}

async function findWritable(server: BluetoothRemoteGATTServer): Promise<{ ch: BluetoothRemoteGATTCharacteristic; service: string }> {
  const services = await server.getPrimaryServices();
  const ordered = [
    ...services.filter((s) => KNOWN_PRINTER_SERVICES.includes(s.uuid)),
    ...services.filter((s) => !KNOWN_PRINTER_SERVICES.includes(s.uuid)),
  ];
  for (const s of ordered) {
    let chars: BluetoothRemoteGATTCharacteristic[] = [];
    try {
      chars = await s.getCharacteristics();
    } catch {
      continue; // service not readable / blocklisted
    }
    const ch = chars.find((c) => c.properties.writeWithoutResponse) ?? chars.find((c) => c.properties.write);
    if (ch) return { ch, service: s.uuid };
  }
  throw new Error("Printer found, but it has no writable Bluetooth characteristic we can use");
}

export class WebBluetoothTransport implements PrintTransport {
  readonly name = "Bluetooth (BLE)";
  private ch: BluetoothRemoteGATTCharacteristic | null = null;
  private onDisconnect: (() => void) | null = null;
  private connecting: Promise<void> | null = null;
  private readonly handleDisconnect = () => {
    this.ch = null;
    this.onDisconnect?.();
  };
  diagnostics: BleDiagnostics | null = null;

  private constructor(
    private device: BluetoothDevice,
    private opts: BleOptions,
  ) {}

  get target(): string {
    return `ble:${this.device.name ?? this.device.id}`;
  }

  /** Must be called from a user tap (browser rule for Bluetooth device pickers). */
  static async pick(opts: BleOptions, onDisconnect: () => void): Promise<WebBluetoothTransport> {
    if (!webBluetoothAvailable()) throw new Error("This browser has no Web Bluetooth. On iPad/iPhone use the Bluefy browser.");
    const device = await navigator.bluetooth.requestDevice(
      opts.acceptAllDevices
        ? { acceptAllDevices: true, optionalServices: KNOWN_PRINTER_SERVICES }
        : {
            filters: [
              { namePrefix: "JP" },
              { namePrefix: "MPT" },
              { namePrefix: "Printer" },
              { namePrefix: "BlueTooth" },
              ...KNOWN_PRINTER_SERVICES.map((s) => ({ services: [s] })),
            ],
            optionalServices: KNOWN_PRINTER_SERVICES,
          },
    );
    const t = WebBluetoothTransport.fromDevice(device, opts, onDisconnect);
    await t.connect();
    return t;
  }

  /** Wraps a device the browser already has permission for (from pick() or navigator.bluetooth.getDevices()). */
  static fromDevice(device: BluetoothDevice, opts: BleOptions, onDisconnect: () => void): WebBluetoothTransport {
    const t = new WebBluetoothTransport(device, opts);
    t.onDisconnect = onDisconnect;
    device.addEventListener("gattserverdisconnected", t.handleDisconnect);
    return t;
  }

  /**
   * Devices this site was allowed to use before (survives a Bluefy restart if the browser supports it).
   * Returns [] when the browser has no getDevices().
   */
  static async rememberedDevices(): Promise<BluetoothDevice[]> {
    if (!webBluetoothAvailable()) return [];
    const bt = navigator.bluetooth as Bluetooth & { getDevices?: () => Promise<BluetoothDevice[]> };
    if (typeof bt.getDevices !== "function") return [];
    try {
      return await bt.getDevices();
    } catch {
      return [];
    }
  }

  get deviceId(): string {
    return this.device.id;
  }

  /**
   * (Re)connects to the already-chosen device; no user tap needed. Gives up after 10 s and then cancels the
   * pending attempt, so stale connection attempts never pile up in the Bluetooth stack.
   * Concurrent callers share one attempt.
   */
  connect(): Promise<void> {
    if (this.isConnected()) return Promise.resolve();
    this.connecting ??= this.doConnect().finally(() => {
      this.connecting = null;
    });
    return this.connecting;
  }

  private async doConnect(): Promise<void> {
    if (!this.device.gatt) throw new Error("Device has no GATT server");
    const gatt = this.device.gatt;
    let timedOut = false;
    const server = gatt.connected
      ? gatt
      : await Promise.race([
          gatt.connect(),
          sleep(10_000).then(() => {
            timedOut = true;
            throw new Error("Printer did not answer (is it on and nearby?)");
          }),
        ]).catch((err) => {
          if (timedOut) {
            try {
              gatt.disconnect(); // cancel the attempt still pending in the browser
            } catch {}
          }
          throw err;
        });
    const { ch, service } = await findWritable(server);
    this.ch = ch;
    this.diagnostics = {
      deviceName: this.device.name ?? "(no name)",
      service,
      characteristic: ch.uuid,
      withoutResponse: ch.properties.writeWithoutResponse,
    };
  }

  isConnected(): boolean {
    return !!this.ch && !!this.device.gatt?.connected;
  }

  setOptions(opts: BleOptions) {
    this.opts = opts;
  }

  async send(bytes: Uint8Array): Promise<void> {
    if (!this.isConnected()) await this.connect();
    const ch = this.ch!;
    const size = Math.max(20, Math.min(512, this.opts.chunkSize));
    for (let i = 0; i < bytes.length; i += size) {
      const chunk = bytes.slice(i, i + size);
      if (ch.properties.writeWithoutResponse) await ch.writeValueWithoutResponse(chunk);
      else await ch.writeValueWithResponse(chunk);
      if (this.opts.delayMs > 0) await sleep(this.opts.delayMs);
    }
  }

  /** Stops listening to this device without dropping the Bluetooth link (another transport takes it over). */
  detach(): void {
    this.onDisconnect = null;
    this.device.removeEventListener("gattserverdisconnected", this.handleDisconnect);
  }

  disconnect(): void {
    this.detach();
    this.device.gatt?.disconnect();
    this.ch = null;
  }
}
