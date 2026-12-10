import type { Metadata } from "next";
import { KitchenAdmin } from "./KitchenAdmin";

export const metadata: Metadata = { title: "Kitchen counts · Tentpole" };

export default function AdminKitchenPage() {
  return <KitchenAdmin />;
}
