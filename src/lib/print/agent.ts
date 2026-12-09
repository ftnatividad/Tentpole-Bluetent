import type { PrintTransport } from "./transports/types";

/**
 * Print agent loop: claim the next queued job, send it to the transport, acknowledge.
 * Runs on the one device that can reach the printer; any device can enqueue jobs.
 */
export interface AgentEvents {
  onStatus(msg: string): void;
  onPrinted(jobId: string): void;
  onError(jobId: string | null, msg: string): void;
}

export function agentId(): string {
  const KEY = "bt.printAgentId";
  let id = localStorage.getItem(KEY);
  if (!id) {
    id = `agent-${crypto.randomUUID()}`;
    localStorage.setItem(KEY, id);
  }
  return id;
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (res.status === 401) throw new Error("Signed out — unlock the app again");
  if (!res.ok) throw new Error(`Server error ${res.status}`);
  return res.json() as Promise<T>;
}

/** Starts polling; returns a stop function. Processes one job at a time, back-to-back while the queue has work. */
export function startAgent(transport: () => PrintTransport | null, events: AgentEvents, intervalMs = 2000): () => void {
  const id = agentId();
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const tick = async () => {
    if (stopped) return;
    let more = false;
    const t = transport();
    if (t && t.isConnected()) {
      let jobId: string | null = null;
      try {
        const { job } = await post<{ job: { id: string; payloadBase64: string } | null }>("/api/print-jobs/claim", { agentId: id });
        if (job) {
          jobId = job.id;
          events.onStatus("Printing…");
          try {
            await t.send(fromBase64(job.payloadBase64));
            await post("/api/print-jobs/ack", { id: job.id, agentId: id, ok: true, target: t.target });
            events.onPrinted(job.id);
            more = true;
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            await post("/api/print-jobs/ack", { id: job.id, agentId: id, ok: false, error: msg, target: t.target }).catch(() => {});
            events.onError(job.id, msg);
          }
        }
        events.onStatus("Ready — waiting for orders");
      } catch (err) {
        events.onError(jobId, err instanceof Error ? err.message : String(err));
      }
    }
    if (!stopped) timer = setTimeout(tick, more ? 200 : intervalMs);
  };
  void tick();
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}
