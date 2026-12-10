import type { Metadata } from "next";
import { ReceiptAdmin } from "./ReceiptAdmin";

export const metadata: Metadata = { title: "Receipt · Tentpole" };

export default function AdminReceiptPage() {
  return <ReceiptAdmin />;
}
