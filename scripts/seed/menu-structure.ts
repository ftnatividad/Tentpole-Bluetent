/**
 * How the 61 product IDs group into menu items and option sets (DECISIONS.md §4).
 * This is the initial structure only — afterwards the owner edits menu items in the admin screens.
 * The seed checks every ID here against product_mapping_and_prices.csv and fails on any mismatch.
 */
export interface MenuItemDef {
  id: string;
  name: string;
  category: "burgers" | "bites" | "beverages";
  active: boolean;
  variants: { productId: string; option: string | null }[];
}

const STACK = ["Single", "Double", "Triple", "Quadruple"];

function stack(id: string, name: string, firstNum: number, active = true): MenuItemDef {
  return {
    id,
    name,
    category: "burgers",
    active,
    variants: STACK.map((option, i) => ({ productId: `BG${String(firstNum + i).padStart(3, "0")}`, option })),
  };
}

export const CATEGORIES = [
  { id: "burgers", name: "Burgers", sortOrder: 1 },
  { id: "bites", name: "Bites", sortOrder: 2 },
  { id: "beverages", name: "Beverages", sortOrder: 3 },
  { id: "add-ons", name: "Add-ons", sortOrder: 4 },
] as const;

/**
 * Products added after the source data was exported (owner, 2026-12): not in product_mapping_and_prices.csv,
 * so their hand-set prices live here. grabPesos null = Store-only (hidden in Grab mode) until the owner sets one.
 * The same rows are applied to an existing database by db/migrations/0001_beverage_option_groups.sql (Grab prices for BV020–023 by 0002_new_coffee_grab_prices.sql).
 */
export const EXTRA_PRODUCTS: { productId: string; displayName: string; storePesos: number; grabPesos: number | null }[] = [
  { productId: "BV017", displayName: "Lemon and Mint Smoothie", storePesos: 70, grabPesos: 90 },
  { productId: "BV018", displayName: "Strawberry Lemon Mint Smoothie", storePesos: 70, grabPesos: 90 },
  { productId: "BV019", displayName: "Mango Lemon Mint Smoothie", storePesos: 70, grabPesos: 90 },
  { productId: "BV020", displayName: "Mocha Latte", storePesos: 100, grabPesos: 130 },
  { productId: "BV021", displayName: "Choco Banana", storePesos: 120, grabPesos: 155 },
  { productId: "BV022", displayName: "Banana Frappe", storePesos: 120, grabPesos: 155 },
  { productId: "BV023", displayName: "Avocado Frappe", storePesos: 120, grabPesos: 155 },
];

/** Owner renames (2026-12) over the CSV's "Standard Product" names. */
export const DISPLAY_NAMES: Record<string, string> = {
  BB005: "Chick n' Mac",
  BB006: "Double Chick n' Mac",
  BB007: "Chick n' Fries",
  BB008: "Double Chick n' Fries",
};

const FLAVOURS = ["Strawberry", "Mango", "Banana", "Melon", "Avocado", "Guyabano"];

export const MENU: MenuItemDef[] = [
  // Patty-only family
  stack("burger-fries", "Burger Fries", 1),
  stack("tlc", "TLC", 9),
  stack("chili-burger", "Chili Burger", 17),
  // Patty + bacon family
  stack("bacon-burger", "Bacon Burger", 5),
  stack("blt-burger", "BLT Burger", 13),
  stack("chili-bacon-burger", "Chili Bacon Burger", 21),
  // Discontinued bacon-only sandwiches (history only — never merge with the active burgers)
  stack("old-bacon-fries", "Bacon Fries (old sandwich)", 25, false),
  stack("old-blt", "BLT (old sandwich)", 29, false),
  stack("old-chili-bacon", "Chili Bacon (old sandwich)", 33, false),
  {
    id: "box-of-fries",
    name: "Box of Fries",
    category: "bites",
    active: true,
    variants: [
      { productId: "BB001", option: "Plain" },
      { productId: "BB002", option: "with Chili" },
      { productId: "BB003", option: "with Bacon" },
      { productId: "BB004", option: "with Chili & Bacon" },
    ],
  },
  {
    id: "chicken-mac",
    name: "Chick n' Mac",
    category: "bites",
    active: true,
    variants: [
      { productId: "BB005", option: "Single" },
      { productId: "BB006", option: "Double" },
    ],
  },
  {
    id: "chicken-fries",
    name: "Chick n' Fries",
    category: "bites",
    active: true,
    variants: [
      { productId: "BB007", option: "Single" },
      { productId: "BB008", option: "Double" },
    ],
  },
  { id: "chicken-sandwich", name: "Chicken Sandwich", category: "bites", active: true, variants: [{ productId: "BB009", option: null }] },
  // Beverages: one tile per drink type, flavours/drinks as options (owner, 2026-12). Same price per type.
  {
    id: "shake",
    name: "Shake",
    category: "beverages",
    active: true,
    variants: FLAVOURS.map((option, i) => ({ productId: `BV${String(1 + i * 2).padStart(3, "0")}`, option })),
  },
  {
    id: "smoothie",
    name: "Smoothie",
    category: "beverages",
    active: true,
    variants: [
      ...FLAVOURS.map((option, i) => ({ productId: `BV${String(2 + i * 2).padStart(3, "0")}`, option })),
      { productId: "BV017", option: "Lemon and Mint" },
      { productId: "BV018", option: "Strawberry Lemon Mint" },
      { productId: "BV019", option: "Mango Lemon Mint" },
    ],
  },
  {
    id: "coffee",
    name: "Coffee",
    category: "beverages",
    active: true,
    variants: [
      { productId: "BV013", option: "Vietnamese Iced Coffee" },
      { productId: "BV014", option: "Iced Spanish Latte" },
      { productId: "BV015", option: "16oz Americano" },
      { productId: "BV016", option: "8oz Americano" },
      { productId: "BV020", option: "Mocha Latte" },
      { productId: "BV021", option: "Choco Banana" },
      { productId: "BV022", option: "Banana Frappe" },
      { productId: "BV023", option: "Avocado Frappe" },
    ],
  },
];

/** BOM / recipe component names that differ from the product master's generic ingredient names. */
export const INGREDIENT_SYNONYMS: Record<string, string> = {
  macaroni: "Elbow Macaroni",
  ice: "Crushed Ice",
};

/** Default receipt settings until the owner edits them (footer text is open item §7.7). */
export const DEFAULT_SETTINGS = {
  // The logo already carries "BLUE TENT / Burgers and Shakes"; header = lines printed under it.
  "receipt.header": ["58 Siapno Road, Baguio City"],
  "receipt.footer": ["Thank you!"],
  "business.hours": { days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], open: "12:00", close: "18:00" },
} as const;
