import type { Metadata } from "next";
import { MenuAdmin } from "./MenuAdmin";

export const metadata: Metadata = { title: "Menu & prices · Tentpole" };

export default function AdminMenuPage() {
  return <MenuAdmin />;
}
