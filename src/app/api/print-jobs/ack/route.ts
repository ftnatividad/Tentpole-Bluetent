import { z } from "zod";
import { handler } from "@/server/http";
import { ackJob } from "@/server/print/queue";

const Body = z.object({
  id: z.uuid(),
  agentId: z.string().min(8).max(64),
  ok: z.boolean(),
  error: z.string().max(500).nullable().default(null),
  target: z.string().max(100).nullable().default(null),
});

export const POST = handler("staff", Body, async (b) => ({ acknowledged: await ackJob(b.id, b.agentId, b.ok, b.error, b.target) }));
