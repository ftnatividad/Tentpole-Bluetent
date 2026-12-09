import { handler } from "@/server/http";
import { costingActionSchema, loadAdminCosting, runCostingAction } from "@/server/admin/costing";

/** Admin: ingredients, sub-recipes and menu recipes (BOM). */
export const GET = handler("admin", null, async () => loadAdminCosting());

/** Admin: one recipe-data change. Returns the fresh data. */
export const POST = handler("admin", costingActionSchema, async (body) => {
  const result = await runCostingAction(body);
  return { ...result, costing: await loadAdminCosting() };
});
