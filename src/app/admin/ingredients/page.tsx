import type { Metadata } from "next";
import { IngredientsAdmin } from "./IngredientsAdmin";

export const metadata: Metadata = { title: "Ingredients · Tentpole" };

export default function AdminIngredientsPage() {
  return <IngredientsAdmin />;
}
