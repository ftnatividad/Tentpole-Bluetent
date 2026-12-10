import { parseIsoDate } from "@/lib/business-date";
import { analyticsForRange } from "@/server/analytics";
import { HttpError, handler } from "@/server/http";

/** Back office: sales for ?from=YYYY-MM-DD&to=YYYY-MM-DD (up to a year). */
export const GET = handler("admin", null, async (_body, req) => {
  const sp = new URL(req.url).searchParams;
  const from = sp.get("from") ?? "";
  const to = sp.get("to") ?? from;
  try {
    parseIsoDate(from);
    parseIsoDate(to);
  } catch {
    throw new HttpError(400, "Invalid date");
  }
  return analyticsForRange(from, to);
});
