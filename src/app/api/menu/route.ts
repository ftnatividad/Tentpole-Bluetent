import { handler } from "@/server/http";
import { loadPosMenu } from "@/server/menu";

/** Active menu with current Store and Grab prices, for the POS. */
export const GET = handler("staff", null, async () => {
  const { menu } = await loadPosMenu();
  return { menu, loadedAt: new Date().toISOString() };
});
