import { handler } from "@/server/http";
import { kitchenAdminSchema, loadAdminKitchen, runKitchenAdmin } from "@/server/admin/kitchen";

/** Admin: kitchen components and how many of each a menu option needs. */
export const GET = handler("admin", null, async () => loadAdminKitchen());

export const POST = handler("admin", kitchenAdminSchema, async (body) => ({ ...(await runKitchenAdmin(body)), kitchen: await loadAdminKitchen() }));
