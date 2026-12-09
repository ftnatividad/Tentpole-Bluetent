import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, type Db } from "@/server/db/client";
import { printJob, setting } from "@/server/db/schema";
import { renderReceipt } from "@/lib/receipt/render";
import type { ReceiptModel } from "@/lib/receipt/model";

/** A claimed job not acknowledged within this time goes back to the queue (agent crashed / lost connection). */
export const STALE_CLAIM_SECONDS = 60;
/** After this many failed attempts a job stays 'failed' until someone retries it. */
export const MAX_ATTEMPTS = 5;

export async function receiptSettings(): Promise<{ header: string[]; footer: string[] }> {
  const rows = await db.select().from(setting).where(sql`${setting.key} in ('receipt.header', 'receipt.footer')`);
  const get = (k: string, d: string[]) => {
    const v = rows.find((r) => r.key === k)?.value;
    return Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : d;
  };
  return { header: get("receipt.header", ["58 Siapno Road, Baguio City"]), footer: get("receipt.footer", ["Thank you!"]) };
}

/** db itself or a transaction (so an order and its print job commit together). */
export type Executor = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

export async function enqueueReceipt(
  model: ReceiptModel,
  kind: "receipt" | "reprint" | "test",
  orderId: string | null = null,
  exec: Executor = db,
) {
  const { bytes, previewText } = renderReceipt(model);
  const [row] = await exec
    .insert(printJob)
    .values({ kind, orderId, payload: Buffer.from(bytes), previewText })
    .returning({ id: printJob.id, createdAt: printJob.createdAt });
  return row;
}

export interface ClaimedJob {
  id: string;
  kind: string;
  payloadBase64: string;
  previewText: string;
  attempts: number;
}

/** Atomically claims the oldest queued job for this agent (safe with several agents: SKIP LOCKED). */
export async function claimNextJob(agentId: string): Promise<ClaimedJob | null> {
  return db.transaction(async (tx) => {
    await tx
      .update(printJob)
      .set({ status: "queued", claimedBy: null, claimedAt: null, error: "Claim expired; re-queued" })
      .where(and(eq(printJob.status, "claimed"), sql`${printJob.claimedAt} < now() - make_interval(secs => ${STALE_CLAIM_SECONDS})`));
    const rows = await tx.execute<{ id: string; kind: string; payload: Buffer; preview_text: string; attempts: number }>(sql`
      update print_job set status = 'claimed', claimed_by = ${agentId}, claimed_at = now(), attempts = attempts + 1
      where id = (
        select id from print_job where status = 'queued' order by created_at for update skip locked limit 1
      )
      returning id, kind, payload, preview_text, attempts`);
    const r = rows[0];
    if (!r) return null;
    return { id: r.id, kind: r.kind, payloadBase64: Buffer.from(r.payload).toString("base64"), previewText: r.preview_text, attempts: r.attempts };
  });
}

/** Agent reports the outcome. Only the agent holding the claim can ack it (prevents double processing). */
export async function ackJob(id: string, agentId: string, ok: boolean, error: string | null, target: string | null): Promise<boolean> {
  const where = and(eq(printJob.id, id), eq(printJob.status, "claimed"), eq(printJob.claimedBy, agentId));
  if (ok) {
    const r = await db.update(printJob).set({ status: "done", printedAt: new Date(), error: null, target }).where(where).returning({ id: printJob.id });
    return r.length > 0;
  }
  const r = await db
    .update(printJob)
    .set({
      status: sql`case when ${printJob.attempts} >= ${MAX_ATTEMPTS} then 'failed'::print_job_status else 'queued'::print_job_status end`,
      claimedBy: null,
      claimedAt: null,
      error: (error ?? "Print failed").slice(0, 500),
      target,
    })
    .where(where)
    .returning({ id: printJob.id });
  return r.length > 0;
}

/** Manually move a job: retry (back to queue) or skip (mark failed, will not print). */
export async function setJobStatus(id: string, action: "retry" | "skip"): Promise<boolean> {
  const r = await db
    .update(printJob)
    .set(
      action === "retry"
        ? { status: "queued", attempts: 0, claimedBy: null, claimedAt: null, error: null }
        : { status: "failed", claimedBy: null, claimedAt: null, error: "Skipped by staff" },
    )
    .where(eq(printJob.id, id))
    .returning({ id: printJob.id });
  return r.length > 0;
}

export async function recentJobs(limit = 20) {
  return db
    .select({
      id: printJob.id,
      kind: printJob.kind,
      status: printJob.status,
      attempts: printJob.attempts,
      error: printJob.error,
      target: printJob.target,
      createdAt: printJob.createdAt,
      printedAt: printJob.printedAt,
      previewText: printJob.previewText,
    })
    .from(printJob)
    .orderBy(desc(printJob.createdAt))
    .limit(limit);
}
