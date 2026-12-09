import type { Metadata } from "next";
import { KitchenAdmin } from "./KitchenAdmin";

export const metadata: Metadata = { title: "Kitchen counts · Blue Tent" };

export default function AdminKitchenPage() {
  return <KitchenAdmin />;
}
