import { z } from "zod";
import { handler } from "@/server/http";
import { recentJobs, setJobStatus } from "@/server/print/queue";

/** GET: recent jobs for the printer screen. POST: retry or skip one job. */
export const GET = handler("staff", null, async () => ({ jobs: await recentJobs() }));

export const POST = handler("staff", z.object({ id: z.uuid(), action: z.enum(["retry", "skip"]) }), async (b) => ({
  updated: await setJobStatus(b.id, b.action),
}));
