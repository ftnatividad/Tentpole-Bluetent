import type { Metadata } from "next";
import { RecipesAdmin } from "./RecipesAdmin";

export const metadata: Metadata = { title: "Recipes · Tentpole" };

export default function AdminRecipesPage() {
  return <RecipesAdmin />;
}
