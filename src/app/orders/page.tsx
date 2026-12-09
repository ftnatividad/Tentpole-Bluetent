import type { Metadata } from "next";
import { OrdersClient } from "./OrdersClient";

export const metadata: Metadata = { title: "Orders · Blue Tent" };

export default function OrdersPage() {
  return <OrdersClient />;
}
