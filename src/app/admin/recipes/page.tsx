import type { Metadata } from "next";
import { RecipesAdmin } from "./RecipesAdmin";

export const metadata: Metadata = { title: "Recipes · Blue Tent" };

export default function AdminRecipesPage() {
  return <RecipesAdmin />;
}
