import { handler } from "@/server/http";
import { loadAdminMenu, menuActionSchema, runMenuAction } from "@/server/admin/menu";

/** Admin: whole menu incl. inactive items and price history. */
export const GET = handler("admin", null, async () => loadAdminMenu());

/** Admin: one menu change (save item/option, reorder, set/cancel a price, Grab markup). Returns the fresh menu. */
export const POST = handler("admin", menuActionSchema, async (body) => {
  const result = await runMenuAction(body);
  return { ...result, menu: await loadAdminMenu() };
});
