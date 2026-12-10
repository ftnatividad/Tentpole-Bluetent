import type { Metadata } from "next";
import { KitchenClient } from "./KitchenClient";

export const metadata: Metadata = { title: "Kitchen · Tentpole" };

export default function KitchenPage() {
  return <KitchenClient />;
}
