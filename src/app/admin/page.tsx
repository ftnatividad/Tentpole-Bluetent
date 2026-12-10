import type { Metadata } from "next";
import Link from "next/link";
import { HomeButton } from "@/components/HomeButton";

export const metadata: Metadata = { title: "Back office · Tentpole" };

const TILES = [
  { href: "/admin/analytics", label: "Analytics", note: "Sales by day, week, month or year, with charts and best sellers", tone: "bg-store text-white" },
  { href: "/admin/menu", label: "Menu & prices", note: "Items, options, add-ons, Store and Grab prices, On Grab", tone: "bg-store-soft text-store-ink" },
  { href: "/admin/recipes", label: "Recipes", note: "What goes into each menu item, and sub-recipes (sauces, patties…)", tone: "bg-grab-soft text-grab-ink" },
  { href: "/admin/ingredients", label: "Ingredients", note: "Ingredients and packaging: unit and edible yield", tone: "bg-card" },
  { href: "/admin/kitchen", label: "Kitchen counts", note: "What the cook counts per item: patty, bacon, fries…", tone: "bg-warn-soft text-ink" },
  { href: "/admin/receipt", label: "Receipt", note: "Header and footer text, with a preview", tone: "bg-card" },
];

export default function AdminPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-6">
      <header className="mb-6 flex items-center gap-3">
        <HomeButton />
        <h1 className="text-2xl font-bold">Back office</h1>
      </header>
      <div className="grid gap-4 sm:grid-cols-2">
        {TILES.map((t) => (
          <Link key={t.href} href={t.href} className={`press rounded-4xl p-6 ${t.tone}`}>
            <div className="text-2xl font-bold">{t.label}</div>
            <div className="opacity-75">{t.note}</div>
          </Link>
        ))}
      </div>
      <p className="mt-6 px-2 text-sm text-muted">
        Changes save straight away. The POS picks up menu and price changes within 5 minutes (or when it is reopened). Product IDs are given
        automatically and never change, because past sales point to them.
      </p>
    </main>
  );
}
