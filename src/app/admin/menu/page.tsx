import type { Metadata } from "next";
import { MenuAdmin } from "./MenuAdmin";

export const metadata: Metadata = { title: "Menu & prices · Blue Tent" };

export default function AdminMenuPage() {
  return <MenuAdmin />;
}
