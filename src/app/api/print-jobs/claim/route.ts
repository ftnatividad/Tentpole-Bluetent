import { z } from "zod";
import { handler } from "@/server/http";
import { claimNextJob } from "@/server/print/queue";

export const POST = handler("staff", z.object({ agentId: z.string().min(8).max(64) }), async (body) => ({
  job: await claimNextJob(body.agentId),
}));
