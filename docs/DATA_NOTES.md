# Data notes — what is in /data and what is wrong with it

Original workbook: data/source/BT_Financial_System.xlsx (do not edit; CSV copies are in /data).

| File | Rows | Notes |
|---|---|---|
| product_mapping_and_prices.csv | 61 | 49 active (BG/BB/BV IDs) + 12 discontinued; has Store and Grab price. Source for menu/variants/prices |
| product_master.csv | ~90 | ING-/PKG-/RCP- items, pack size, std unit, edible yield %. Packaging and recipe rows lack pack sizes |
| menu_bom.csv | 334 lines / 49 products | Quantities filled in; unit costs blank |
| subrecipes.csv, subrecipe_lines.csv | 9 / 33 | Recipe structure only; batch quantities, yields and costs are BLANK |
| purchases.csv | ~889 | See issues below |
| history_orders_kyte.csv | 3,685 | 2025-09-20 to 2026-09-19, all "Cash", discount/delivery always 0 |
| history_order_lines_kyte.csv | 9,401 | Orders split into lines with Channel and Product ID |

## Known issues to handle in the import (do not silently "fix" — log what changed)
1. Kyte "Profits" column in the original dump is unreliable (built on incomplete costs). Not exported; ignore.
2. 115 of 9,401 order lines have no Product ID. Report them, let the owner map via product_alias.
3. 7 orders have status pending/confirmed instead of Sale. Ask the owner.
4. Emoji in Grab item names are corrupted (mojibake like "ðŸŸ¢" = a green-circle marker Kyte used for Grab items). Treat it as a Grab marker; Channel column already carries this.
5. Purchases: no Item ID filled in for any row; merchant spelled many ways (SaveMore / saveMore / Save More; Victoria Supermart / Victoria SuperMarket Mabini …); 328 rows have no Business/Household category (336 Household, 225 Business). Columns ending "(h)" are helper columns from the workbook, may be superseded.
6. Purchase dates only cover 2026-03-27 to 2026-08-11, while sales cover 12 months, so historical profit is only computable for that window.
7. RESOLVED: 889 rows = 769 real purchases + 120 blank rows (only the "(h)" helper columns filled). 208 of the real rows (not 328) lack a Business/Household category. The "(h)" helper columns are unreliable ("Ingredinet(h)" says "Corriander" on household rows) and the seed ignores them. One more row (PUR-00233, zero cost) is skipped, so 768 load.
7a. menu_bom.csv: 31 lines have NO quantity (Ice in all 16 beverages; Fries/Macaroni/Parmesan/Cheese Sauce in BB items). Imported as "cost incomplete". BOM/recipe names are generic ingredients; "Macaroni" = Elbow Macaroni and "Ice" = Crushed Ice.
8. RESOLVED: BLT Burger and Chili Bacon Burger are active patty+bacon burgers. The discontinued BLT/Chili Bacon/Bacon Fries were bacon-only sandwiches. Their Grab prices equal Store prices by owner decision.
9. 8oz Americano (BV016) has no Grab price — treat as Store-only (confirm).
10. Unit costs in Menu_BOM / SubRecipe_BOM / Ingredient_Cost_Lookup are empty because the owners lack time and some portion data. CONFIRMED: costs will be filled in later through the admin screens. The system must run, and sales must work, with zero cost data.
11. Dashboard sheet in the workbook is empty; ideas for metrics are in the workbook's "guide" sheet and the overview.
12. The Kyte data in the workbook ends 2026-09-19. A reorganised Kyte menu started 2026-09-20. UPDATE Dec 2026: that period can no longer be exported from Kyte, so it is lost to the system. Build a one-off Kyte CSV importer (splits bundled item text into lines, tags Store/Grab, maps names via product_alias) that works for both old and new menu names, so the later export can be imported without Excel/Power Query.
13. Grab prices were hand-adjusted: never compute one channel's price from the other in code.
