import { handler } from "@/server/http";
import { kitchenActionSchema, loadKitchen, runKitchenAction } from "@/server/kitchen";

/** Kitchen screen: today's open orders broken down for the cook. */
export const GET = handler("staff", null, async () => ({ board: await loadKitchen() }));

/** tick / untick / clearAll; returns the fresh board. */
export const POST = handler("staff", kitchenActionSchema, async (body) => runKitchenAction(body));
