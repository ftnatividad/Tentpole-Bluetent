import { z } from "zod";
import { businessDateOf } from "@/lib/business-date";
import { sampleReceipt } from "@/lib/receipt/sample";
import { handler } from "@/server/http";
import { enqueueReceipt, receiptSettings } from "@/server/print/queue";

const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", hour12: false });

/** Queues a sample receipt (printing spike / printer check). */
export const POST = handler("staff", z.object({ grab: z.boolean().default(true) }), async (body) => {
  const now = new Date();
  const { header, footer } = await receiptSettings();
  const job = await enqueueReceipt(sampleReceipt({ grab: body.grab, date: businessDateOf(now), time: timeFmt.format(now), header, footer }), "test");
  return { job };
});
