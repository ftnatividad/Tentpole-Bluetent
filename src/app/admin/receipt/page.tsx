import type { Metadata } from "next";
import { ReceiptAdmin } from "./ReceiptAdmin";

export const metadata: Metadata = { title: "Receipt · Blue Tent" };

export default function AdminReceiptPage() {
  return <ReceiptAdmin />;
}
