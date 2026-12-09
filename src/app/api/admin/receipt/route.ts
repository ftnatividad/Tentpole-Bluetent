import { z } from "zod";
import { cleanReceiptLines } from "@/lib/admin";
import { db } from "@/server/db/client";
import { setting } from "@/server/db/schema";
import { HttpError, handler } from "@/server/http";
import { receiptSettings } from "@/server/print/queue";

/** Admin: receipt header lines (under the logo) and footer lines. */
export const GET = handler("admin", null, async () => receiptSettings());

export const POST = handler("admin", z.object({ header: z.array(z.string()).max(10), footer: z.array(z.string()).max(10) }), async (body) => {
  let header: string[], footer: string[];
  try {
    header = cleanReceiptLines(body.header);
    footer = cleanReceiptLines(body.footer);
  } catch (e) {
    throw new HttpError(422, e instanceof Error ? e.message : "Invalid receipt text");
  }
  await db.transaction(async (tx) => {
    for (const [key, value] of [["receipt.header", header], ["receipt.footer", footer]] as const)
      await tx.insert(setting).values({ key, value }).onConflictDoUpdate({ target: setting.key, set: { value } });
  });
  return { ok: true, receipt: { header, footer } };
});
