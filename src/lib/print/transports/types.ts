/** A print target the agent can send ESC/POS bytes to (DECISIONS §1a: swappable). */
export interface PrintTransport {
  readonly name: string;
  /** e.g. 'ble:JP58H-UB' — stored on the job for diagnostics. */
  readonly target: string;
  isConnected(): boolean;
  send(bytes: Uint8Array): Promise<void>;
  disconnect(): void;
}
