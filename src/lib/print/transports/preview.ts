import type { PrintTransport } from "./types";

/** Development / no-printer target: accepts the bytes and does nothing (the job shows as printed). */
export class PreviewTransport implements PrintTransport {
  readonly name = "Screen preview only";
  readonly target = "preview";
  isConnected() {
    return true;
  }
  async send(): Promise<void> {}
  disconnect() {}
}
