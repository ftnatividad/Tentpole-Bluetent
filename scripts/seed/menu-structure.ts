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

const BEVERAGES: [string, string][] = [
  ["BV001", "Strawberry Shake"],
  ["BV002", "Strawberry Smoothie"],
  ["BV003", "Mango Shake"],
  ["BV004", "Mango Smoothie"],
  ["BV005", "Banana Shake"],
  ["BV006", "Banana Smoothie"],
  ["BV007", "Melon Shake"],
  ["BV008", "Melon Smoothie"],
  ["BV009", "Avocado Shake"],
  ["BV010", "Avocado Smoothie"],
  ["BV011", "Guyabano Shake"],
  ["BV012", "Guyabano Smoothie"],
  ["BV013", "Vietnamese Iced Coffee"],
  ["BV014", "Iced Spanish Latte"],
  ["BV015", "16oz Americano"],
  ["BV016", "8oz Americano"],
];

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
    name: "Chicken Mac",
    category: "bites",
    active: true,
    variants: [
      { productId: "BB005", option: "Single" },
      { productId: "BB006", option: "Double" },
    ],
  },
  {
    id: "chicken-fries",
    name: "Chicken Fries",
    category: "bites",
    active: true,
    variants: [
      { productId: "BB007", option: "Single" },
      { productId: "BB008", option: "Double" },
    ],
  },
  { id: "chicken-sandwich", name: "Chicken Sandwich", category: "bites", active: true, variants: [{ productId: "BB009", option: null }] },
  ...BEVERAGES.map(
    ([productId, name]): MenuItemDef => ({
      id: productId.toLowerCase() + "-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      name,
      category: "beverages",
      active: true,
      variants: [{ productId, option: null }],
    }),
  ),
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
