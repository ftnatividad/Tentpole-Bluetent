# Decisions, rules and data model

Status legend: LOCKED = decided. DEFAULT = proposed, build with it unless owner says otherwise. OPEN = needs owner answer.

## 1. Stack — LOCKED
| Layer | Choice | Why |
|---|---|---|
| App | Next.js + TypeScript + Tailwind, PWA | One codebase for POS, kitchen screen, admin, dashboard; runs on tablet/phone browsers |
| Database | PostgreSQL (Supabase) | Real relational DB shared by all devices at once; SQLite would not suit multiple tablets over the web |
| Photos | Supabase Storage | Menu item photos |
| ORM / migrations | Drizzle + SQL migrations | Schema lives in the repo and is reproducible |
| Hosting | Vercel (app) + Supabase (db) | Low/no cost to start, no server to maintain |
| Kitchen screen updates | Polling every ~2–3 s (MVP) | Simplest reliable option; can upgrade to realtime later |
| Access control | One shared passcode gate (cookie session), optional second admin passcode for price/menu edits | No user accounts, but URL is not open to the internet |
| Receipts | Receipt is rendered as ESC/POS bytes (plus an on-screen preview) and sent through a **print-job queue** with swappable print targets — see §1a | iPad/iPhone cannot use many generic Bluetooth printers; this design survives that |
| Offline | Online-first. API is idempotent (client-generated order UUIDs) so offline order queueing can be added later | Outages are rare; do not let this slow the build |
| Exports | Server-generated CSV and XLSX | Archives saved to owner's own drive |

Supabase note: the free tier may pause inactive projects and may not include downloadable automatic backups. Verify current plan details before go-live, and build the in-app "Export everything" + a scheduled dump regardless.

## 1a. Printing — the main technical risk (devices: iPad Air 3, iPhone 11 Pro Max / 13 Pro / 16; printer: generic 58 mm Bluetooth JP58H)
Fact: iOS/iPadOS Safari has no Web Bluetooth, and many cheap 58 mm Bluetooth printers use "classic" Bluetooth, which iOS apps cannot talk to at all (some retail listings for similar printers say "not compatible with iPhone/iPad"). Whether the JP58H is affected is UNKNOWN until tested.
Architecture (LOCKED): the POS never prints directly. Saving an order creates a `print_job`. A pluggable print target delivers it:
- **Target A — Direct BLE** (only if the JP58H exposes Bluetooth Low Energy): from an iOS-capable path (a Web-Bluetooth-capable iOS browser such as Bluefy, or a small native wrapper app).
- **Target B — Print agent (recommended fallback)**: one always-on device at the counter that CAN drive the printer (e.g. an inexpensive Android phone/tablet, or a small PC, paired to the JP58H) runs a tiny page/app that polls the print queue and prints. iPad and iPhones only take orders; every order prints at the same printer, from any device. Works with a classic-Bluetooth printer.
- **Target C — Replace the printer** with an iOS-friendly 58 mm model (BLE or Wi-Fi/LAN). Cheapest long-term if A and B are unwanted.
- **Target D — Browser/AirPrint** as a last-resort reprint path (needs an AirPrint-capable printer; the JP58H almost certainly is not).
Phase 0 decides A/B/C using the owner test in docs/PRINTER_TEST.md. Receipt content must work in all targets: logo as monochrome bitmap, big GF- number for Grab, 32-characters-per-line text layout.

**DECIDED (Dec 2026): Target A — direct BLE.** Owner test: the iPad sees the printer over BLE as "JP58H-UB"; an iOS printer app prints from iPad and iPhone; Android (RawBT) also works (Target B stays a fallback).
How it runs:
- The counter iPad opens `/print-agent` (later: the POS itself) in the **Bluefy** browser, which has Web Bluetooth. It connects to the JP58H once per session, then polls the `print_job` queue every 2 s, sends ESC/POS bytes in GATT chunks (default 100 bytes, 20 ms apart, adjustable on screen), and acknowledges each job.
- iOS suspends background browser tabs, so the printing page must stay in the foreground on that iPad. Phase 1 therefore embeds the agent in the POS page when it runs in Bluefy. iPhones (Safari) only queue jobs.
- Delivery is at-least-once: if a job is claimed but not acknowledged within 60 s it is re-queued. After 5 failed attempts it stays `failed` until staff tap "Print again". Staff can also "Skip" a queued job.
- Receipts are ASCII-only (thermal codepages have no ₱, so amounts print as "P1,234.00"). The logo is a 384-dot-wide 1-bit raster sent in 24-row `GS v 0` bands.
- VERIFIED on the real hardware (Dec 2026, PRINTER_TEST.md spike table): connection and characteristic found, default chunk 100 / delay 20 ms prints correctly, logo and GF- number size good, iPhone orders print through the iPad. Restarting the printer while Bluefy stays open reconnects automatically. **Closing Bluefy (or both Bluefy and the printer) needs a manual reconnect.**
- Phase 1 (DECIDED): the printer connection lives in one shared place per Bluefy tab and survives moving between POS, Orders and Printer pages. On opening, the app tries to reconnect the remembered printer without the picker (`navigator.bluetooth.getDevices()`, where Bluefy supports it). Otherwise the POS top bar shows a red **Connect printer** button: one tap after Bluefy was closed. Jobs saved meanwhile wait in the queue and print once connected.
- Real Grab booking numbers are up to 3 digits; the app accepts 1–12 digits.

## 2. Business rules
1. **Channels**: Store and Grab. Toggle switchable any time; menu shows the same clean names, price follows channel. Switching channel with a cart open reprices the cart.
2. **Grab**: booking number entered as digits, stored as "GF-" + digits, printed prominently at the top of the receipt. Required to save a Grab order. Some items may be unavailable on Grab (e.g. 8oz Americano has no Grab price) — hide or disable them in Grab mode.
3. **Grab pricing** (CONFIRMED by owner): Grab prices were computed by percentage markup, then rounded by hand to whole numbers divisible by 5, with many last-minute owner adjustments. So store an explicit Store price and Grab price per variant and never derive one from the other. Optional admin helper: "suggest Grab price = Store × (1 + markup %), rounded to nearest 5", which the owner can overwrite.
   **Grab net revenue** (DEFAULT): net = Store price, editable per variant (`grab_net_price`), shown separately from the gross Grab price. Some items (BLT Burger, Chili Bacon Burger) have Grab = Store price, so true net is lower than Store price for them — refine in Phase 5 using a Grab payout statement.
4. **Grab settlement**: Mon–Thu sales are remitted next day before noon; Fri–Sun sales are remitted the following Monday before noon. The store is CLOSED on Sundays (operating days Mon–Sat, 12:00–18:00). Compute expected_settlement_date on each Grab order; allow owner to mark settled. Dashboard shows "Grab receivable".
5. **Payments**: cash only; no payment-method field. No discounts and no free items. Optional cash-tendered/change on the POS screen is nice to have (not stored in reports).
5a. **Add-ons** (CONFIRMED): extras such as extra cheese or extra chili are their own sellable entries with a fixed price (own product ID, prefix BX, category "Add-ons"), added as separate order lines. No modifier/discount logic. Owner must supply the list and prices; they can also be created in the admin screen.
6. **Variants**: each sellable thing has its own Product ID (BG001…, BB001…, BV001…) with its own prices. Option sets differ per item (see 4.2) — model them as data, not as global modifier groups.
7. **Cost of goods**: Menu item cost = sum of its BOM lines. Lines can be raw ingredient, sub-recipe, or packaging. Sub-recipe cost/g = total batch cost / batch yield. Raw ingredient effective cost/unit = pack cost / (pack qty × edible yield %).
8. **Ingredient cost basis** (DEFAULT, matches workbook "Avg Effective Unit Cost"): weighted average over purchases in the last 90 days, with manager override per ingredient (needed for cash wet-market items with no receipts). Costs are effective-dated so old sales keep old costs. OPEN: confirm.
9. **No perpetual inventory.** Do not build stock counts.
10. **Order numbers** (DEFAULT): daily-resetting sequence (001, 002…) plus internal unique id; Kyte-style numbers are legacy only.
11. **Void** (DECIDED, owner 2026-12, replaces the earlier "never deleted" default): two choices only. **Customer cancelled** — the order is kept, shown struck out and faded in its place, and excluded from totals. **Entered by mistake** (duplicate, wrong items, test) — the order, its lines and its print jobs are deleted from the database; it cannot be undone and its daily number is not reused (a gap in the numbers is expected). No free-text reasons.
12. **Pre-orders**: order may have a pick-up time; the kitchen queue sorts by pick-up time if present, else first-come-first-served.
12a. **Off-hours orders** (DECIDED Dec 2026): orders on Sundays or outside 12:00–18:00 are allowed silently. The Kyte history has 53 Sunday and 91 off-hours orders. Hours are informational only (dashboards, settlement).
12b. **POS order saving** (DECIDED, Phase 1): the server re-prices every order from the database; client prices are display-only. If the total the cashier saw differs (a price changed meanwhile), the save is refused and the menu refreshes. Orders, their lines and the receipt print job are saved in one transaction. The POS returns to Store after every saved order and always opens in Store (owner 2026-12); the cart survives a restart. Store mode has a smaller **Save** (no receipt) beside **Save & print**; Grab orders always print. Opening or relaunching the app on Home or Transactions starts on the POS. Staff (not only admin) can void or delete (§11); voids never print.
12c. **Receipt payment line** (DECIDED): Store receipts say "Cash"; Grab receipts say "Paid via Grab".
12c2. **Dine-in / Take-out** (DECIDED, owner 2026-12-12): Store orders may optionally carry `sales_order.service` = 'dine_in' | 'take_out' (NULL = not ticked; DB check: Store only). Ticked → printed double size at the top of the receipt, in the block Grab receipts use for the GF- number; not ticked → no extra line. The receipt TOTAL prints double width + double height (16 columns); an amount too long for one line goes on its own line. Kept on the order only so Transactions and reprints can show it; it is not used in Analytics or any report.

12c3. **Extras** (owner 2026-12-12): the former empty "Add-ons" category (id `add-ons`, product IDs BX…) is shown as **Extras**: Extra Bacon BX001 ₱70, Extra Cheese BX002 ₱15, Extra Chili BX003 ₱20, Extra Fries BX004 ₱10, Store price only. The POS hides any category with nothing sold on the current channel, so Extras do not appear in Grab mode. Grab price correction 2026-12-12: BLT and Chili Bacon Burger Grab = 245/445/635/820 (new price rows from that day; earlier rows were a data-entry error copied from Store). The one order sold at the wrong price, Grab GF-105 order #021 on 2026-12-12 (2 × BLT Burger), was corrected in the database at the owner's request: ₱190 → ₱245 each, line ₱380 → ₱490, order total ₱790 → ₱900. No other order was affected.

12d. **Transactions screen Grab figure** (DECIDED, owner 2026-12): the Transactions screen (formerly "Orders") shows Grab sales minus 23% (Grab's commission) so the view shows roughly what reaches the business; the headline "Total sales" = Store + Grab after commission, and the Grab card also shows the menu-price amount. Display only: nothing is stored, orders and history keep full menu prices, and the real net per item (§2.3) is still refined from a Grab payout statement in Phase 5. Voided orders no longer get a stat card; they stay in the order list, struck through. **v0.5.0 (owner 2026-12-11):** Transactions shows today only (staff API is today-only); past days, weeks, months and years live in Back office → Analytics (admin passcode), using the same Grab-after-commission figure, with charts by hour (day), by day (week/month) and by month (year), plus best sellers.
12e. **Option picker** (DECIDED): picking an option adds one and keeps the picker open (tap again for more, − takes one off, Done closes), because several of the same item per order are common.
12f. **Admin edits** (DECIDED, Phase 2): new menu options get the next product ID of their category (BG/BB/BV/BX); IDs and past prices are never changed or deleted (sales point to them) — items and options are hidden instead. A new price starts "now" or at 00:00 Manila on a chosen future date; only not-yet-started prices can be cancelled. The Grab helper only suggests (default markup 30%, remembered in `setting` `admin.grabMarkupPct`). Recipe lines are replaced as a whole on save; a sub-recipe may not use itself directly or indirectly. Photos are deferred (owner, 2026-12).
12g. **Git identity / deploys**: Vercel (Hobby) blocks deploys whose commit author is not on the owner's GitHub account. This repo's commits use the owner's GitHub identity (set 2026-12 after two blocked deploys).
13. **History**: import the Kyte history (12 months) so dashboards have continuity. Mapping is many-to-one: many old Kyte names -> one Product ID (table product_alias).

## 3. Kitchen Kanban rules
- **Phase 3 as built (owner 2026-12):** the screen is for the **cook only** (no assembler section; the one tablet faces the cook). It shows counters of what is left to make across today's open orders: kitchen components (Patty and Bacon scale with the stack; burger Fries scale only for Burger Fries and Bacon Burger, other burgers 1; Box of Fries for the Box of Fries family; Chicken Fries for Chick n' Fries; Tenders for Chick n' Mac/Fries; Mac; Chicken Fillet) and every drink (the cook makes drinks too). One tap = one unit made and sent off, assigned to the oldest open order that needs it (pre-orders queue at pick-up time minus 20 min); Undo reverses the last tap; Clear all marks everything done. Only progress is stored (`kitchen_progress`); needed amounts come from the order lines, so cancelled/deleted orders drop off. Counts per option live in `variant_kitchen_component` (Admin → Kitchen counts). The original plan below is kept for reference.
- ONE shared screen (kitchen and assembly share a small space), on the iPad Air 3. Cookable-component counts are the priority display. Sections: **Cook** (e.g. "Patties 6, Bacon 3, Fries 4") and **Assembler** (the item build list per order). Beverages appear in the assembler list only (default).
- Cook ticks a component as cooked/dispatched; it clears from Cook and the item appears under Assembler; assembler marks item done; order completes when all items done.
- Component counts come from a kitchen-components definition per variant (see schema). Claude drafts the definitions from data/menu_bom.csv (patty count = stack multiplier, etc.); the owner reviews and corrects them in the admin screen.

## 4. Menu structure (from workbook, 49 active product IDs)
4.1 Burgers (24 variants = 6 burgers × Single/Double/Triple/Quadruple), in two families (CONFIRMED):
   - Patty-only (non-bacon): Burger Fries BG001–004, TLC BG009–012, Chili Burger BG017–020.
   - Patty + bacon: Bacon Burger BG005–008, BLT Burger BG013–016, Chili Bacon Burger BG021–024.
   The discontinued Bacon Fries, BLT and Chili Bacon (BG025–BG036) were bacon-only sandwiches with no patty — a DIFFERENT set of products from the active burgers with similar names. Never merge them.
4.2 Other items with options: Box of Fries BB001–004 (Plain / with Chili / with Bacon / with Chili & Bacon — these are topping options, not stack levels), Chick n' Mac BB005–006 (Single/Double), Chick n' Fries BB007–008 (Single/Double) (renamed from Chicken Mac / Chicken Fries by the owner, 2026-12). Chicken Sandwich BB009 has no options.
4.3 Beverages (owner, 2026-12): three menu items with options; each option keeps its own product ID and prices.
   - **Shake** BV001/003/005/007/009/011: Strawberry, Mango, Banana, Melon, Avocado, Guyabano — all the same price.
   - **Smoothie** BV002/004/006/008/010/012 + new BV017 Lemon and Mint, BV018 Strawberry Lemon Mint, BV019 Mango Lemon Mint — all the same price (new ones ₱70 Store / ₱90 Grab like the others).
   - **Coffee** BV013 Vietnamese Iced Coffee, BV014 Iced Spanish Latte, BV015 16oz Americano, BV016 8oz Americano (Store-only, confirmed), + new BV020 Mocha Latte ₱100 / Grab ₱130, BV021 Choco Banana ₱120 / ₱155, BV022 Banana Frappe ₱120 / ₱155, BV023 Avocado Frappe ₱120 / ₱155 (Grab prices given by the owner 2026-12, migration 0002).
   - The new items are not in the source CSV: they live in `scripts/seed/menu-structure.ts` (EXTRA_PRODUCTS) and were applied to the existing database by `db/migrations/0001_beverage_option_groups.sql`. Prices effective 2026-09-20 like the rest of the menu.
This matches the owner's description: 10 main food items, 9 with option sets. The active menu is exactly the Active rows of data/product_mapping_and_prices.csv (CONFIRMED by owner).
Discontinued IDs (BG025–BG036) are kept for history only.

## 5. Data model (LOCKED in Phase 0; source of truth is `src/server/db/schema/`, migration `db/migrations/0000_init.sql`)
Conventions (DECIDED):
- Prices and totals are integer centavos (`*_cents`).
- Per-unit costs, yields and quantities are `numeric`, handled with decimal.js (never JS floats).
- Timestamps are `timestamptz` (UTC). `business_date` is the Asia/Manila calendar date.

**Menu**
- `category`
- `menu_item(id slug, name, category_id, photo_path, sort_order, active)`
- `variant(product_id PK, menu_item_id, option_label, display_name, sort_order, active, grab_available)`
- `variant_price(variant_id, channel, price_cents, net_cents [Grab only; null = Store price], effective_from)`. The latest row with effective_from ≤ now wins. Seeded prices take effect 2026-09-20 00:00 Manila.
- `product_alias(alias_norm PK, alias_raw, variant_id, source)`. Normalized = lowercase, spaces collapsed, Kyte Grab emoji/mojibake stripped.

**Costing**
- **Ingredient vs SKU split (DECIDED):** recipes and BOM lines reference a generic `ingredient` ("Mayonnaise", "Fries", "Plastic Cup"; kind raw|packaging; std_unit g|mL|piece; edible_yield_pct). Purchases reference a `sku` (a brand pack such as ING-019 Herman Mayonnaise 907 g, with pack_qty). The product master is per brand while the BOM is generic, so ingredient cost = average over its SKUs' purchases.
- `sub_recipe(RCP-…, yield_unit, batch_yield)` + `sub_recipe_line(ingredient_id | child_sub_recipe_id, qty)`
- `bom_line(variant_id, ingredient_id | sub_recipe_id, qty_per_serving, multiplier)`. NULL qty = cost incomplete.
- `ingredient_cost_override(ingredient_id, unit_cost, effective_from, note)` holds the manual basis. The computed basis (90-day weighted average) is calculated on demand.
- `merchant` + `merchant_alias`
- `purchase(legacy_id, purchased_on, merchant_id, description, sku_id, ingredient_id, pack_cost_cents, packs, total_cents, category, used_for, source[receipt|wet_market|legacy_import])`. A check constraint requires category except on legacy imports (208 legacy rows are blank: "needs review", excluded from profit).

**Sales**
- `sales_order(id uuid = client-generated idempotency key, source, business_date, daily_number, legacy_number, legacy_status, channel, grab_ref, status[placed|voided], void_reason, voided_at, pickup_at, subtotal_cents, expected_settlement_date, settled_at)`
  - Checks: Grab app orders need `GF-digits`; Store orders have no grab_ref; app orders need a daily number; voided needs a reason.
  - Unique (business_date, daily_number) for app orders.
- `daily_counter(business_date, last_number)`
- `sales_order_line(order_id, line_no, variant_id, raw_name, qty, unit_price_cents, net_unit_price_cents, line_total_cents, note)`. Prices are a snapshot. Imported Kyte lines may lack prices (the export has none per line).
- COGS is computed as of business_date (not snapshotted), so costs entered later still apply to past sales.

**System**
- `print_job(id, order_id, kind[receipt|reprint|test], payload bytea, preview_text, status[queued|claimed|done|failed], target, attempts, claimed_by, claimed_at, error, printed_at)`
- `setting(key, jsonb)`: passcode hashes (scrypt), receipt header/footer, hours
- `import_log`: every change or skip the seed/importers make

Phase 3: `kitchen_component(id, name, sort_order, active)`, `variant_kitchen_component(variant_id, component_id, qty)`, `kitchen_progress(order_id → sales_order ON DELETE CASCADE, key = component id or 'drink:<variant>', done)`.

## 6. Owner answers (resolved) — Dec 2026
| # | Question | Answer |
|---|---|---|
| 1 | Device & printer | iPad Air 3 (counter/kitchen); iPhone 11 Pro Max, 13 Pro, 16; generic unbranded 58 mm Bluetooth printer JP58H. See §1a |
| 2 | Menu status | Active menu = Active rows of the Product Mapping tab. Patty-only family: Burger Fries, TLC, Chili Burger. Patty+bacon family: Bacon Burger, BLT Burger, Chili Bacon Burger. Discontinued = bacon-only sandwiches |
| 3 | Closed day | Sunday |
| 4 | Offline | Rare outages; offline is nice-to-have, never at the expense of functionality |
| 5 | Admin protection | Two passcodes: staff passcode (POS, kitchen) and admin passcode (menu, prices, costs, exports) |
| 6 | Kitchen screen | Cookable components are the priority; kitchen + assembly share one screen |
| 7 | Receipt | "Blue Tent", 58 Siapno Road, Baguio City; logo; ONE copy |
| 8 | Kyte data since 2026-09-20 | Exists but not yet in the workbook. 20 Sept was when the menu was reorganised, renamed, items discontinued/added and prices changed |
| 9 | Household vs business | Only Business counts toward profit. The person entering each purchase decides Business or Household per entry; Household rows double as the family's personal tracker |
| 10 | Discounts / extras | No discounts or freebies. Extras (extra cheese, chili…) are their own fixed-price entries |
| 11 | Printer test | JP58H-UB found over BLE on iPad; iOS app prints from iPad and iPhone; Android prints too → Target A (§1a) |
| 12 | Logo | `assets/logo/receipt logo.png` (converted by `npm run logo:build`) |
| 13 | Kyte export since 2026-09-20 | **Not possible anymore.** Sales from 2026-09-20 until the new POS goes live are lost to the system; dashboards show a gap for that period. The Kyte importer (Phase 5) is only needed for the 12-month history already in /data |
| 14 | Off-hours orders | Allowed silently (§2.12a) |

Phase 0 setup decisions (Dec 2026):
- The repo root is `bluetent/`. The copies of DECISIONS.md and PRINTER_TEST.md in the parent folder are outside the repo and not maintained.
- Dev uses a hosted Supabase "dev" project (no Docker on the dev PC); a separate "prod" project comes before go-live.
- The seed also reads workbook sheets. Bio_Waste&Edible_Yield gives yields for lettuce (0.6606), strawberry (0.6252) and mango (0.61). Portion_Qty is listed in the seed report but never auto-applied. The 123-row Product Mapping sheet is the same 61 rows plus blank rows. The workbook "(h)" helper columns are ignored as unreliable.

## 7. STILL OPEN
1. ~~Printer test~~ (answered, §6.11; hardware spike passed, §1a).
2. ~~Logo~~ (answered, §6.12). A square app icon would look better than the wide logo on the iPad home screen (optional).
3. ~~Kyte export~~ (answered, §6.13).
4. **Add-ons list**: names, Store price, Grab price (are add-ons sold on Grab?). Needed Phase 2; can be added later in admin.
5. **Grab actual deductions**: one Grab payout statement, to calibrate net revenue. Needed Phase 5.
6. ~~8oz Americano Store-only~~ (confirmed 2026-12). ~~Grab prices for the new coffees~~ (given 2026-12, §4.3).
7. ~~Branding colours~~ (2026-12: warm/pastel theme with Blue Tent blue for Store and sage green for Grab; passcode screen uses "Full Banner 1.png", home-screen icon "home screen logo.png" (black crown on warm off-white) via `npm run brand:build`). **Receipt footer text** still open; the seed defaults it to "Thank you!".
8. **Seed review items** (owner, Phase 2–4). See docs/SEED_REPORT.md:
   - 31 BOM lines have no quantity (Ice in all beverages; Fries/Macaroni/Parmesan/Cheese Sauce in bites)
   - 9 sub-recipes have blank batch yields; RCP-008/009 have no recipe lines
   - 208 purchases have no Business/Household category
   - Merchant names that may be the same shop (e.g. "Victoria Supermart Mabini" vs "Victoria SuperMarket Mabini")
   - 115 unmapped Kyte history lines (Avocado, Extra cheese, Chilidog…)
   - PUR-00721: total ≠ pack cost × packs
