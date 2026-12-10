import type { Metadata } from "next";
import { OrdersClient } from "./OrdersClient";

export const metadata: Metadata = { title: "Transactions · Tentpole" };

export default function OrdersPage() {
  return <OrdersClient />;
}
