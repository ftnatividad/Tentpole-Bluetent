import type { Metadata } from "next";
import { IngredientsAdmin } from "./IngredientsAdmin";

export const metadata: Metadata = { title: "Ingredients · Blue Tent" };

export default function AdminIngredientsPage() {
  return <IngredientsAdmin />;
}
