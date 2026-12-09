import type { Metadata } from "next";
import { KitchenClient } from "./KitchenClient";

export const metadata: Metadata = { title: "Kitchen · Blue Tent" };

export default function KitchenPage() {
  return <KitchenClient />;
}
