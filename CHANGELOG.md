# Changelog

Every release of **Tentpole**, newest first.

## 0.5.1 — 2026-12-12 · Receipt and menu revisions
### Added
- Store mode: optional **Dine-in / Take-out** choice on the POS, in the same spot as Grab's GF- number. When chosen (highlighted) it prints big at the top of the receipt (where Grab receipts show GF-); tap again to clear it. Not chosen = receipt unchanged. Also shown in Transactions.
- **Extras** category on the POS (Store mode only): Extra Bacon ₱70, Extra Cheese ₱15, Extra Chili ₱20, Extra Fries ₱10.
### Changed
- The receipt **TOTAL** now prints double width and double height, so the amount is larger and spaced out (very large amounts move to their own line).
- Dine-in / Take-out buttons are a plain highlight (no round tick mark).
- Removed the "Screen may sleep… Auto-Lock → Never" hint from the POS, Kitchen and Printer screens.
### Fixed
- Grab prices for **BLT Burger** and **Chili Bacon Burger** were wrongly the same as Store: now Single ₱245, Double ₱445, Triple ₱635, Quadruple ₱820 (from 12 Dec 2026; orders already saved keep the price they were sold at).

## 0.5.0 — 2026-12-11
### Added
- The software is now called **Tentpole** (home screen, tab title, README).
- **Analytics** in the back office: sales for any day, week, month or year, with charts (by hour, by day, by month), Store/Grab split and best sellers.
- Changelog (this file) and version tags on GitHub, kept up to date with every release.
### Changed
- Home: Tentpole name beside the logo, a striped band under the header, square tiles; **Admin** renamed **Back office** and moved to a smaller button at the bottom.
- Transactions shows **today only**; past days, weeks and months moved to Analytics.
- README rewritten; the old setup guide moved to `docs/SETUP.md`.
### Fixed
- The passcode screen had no way back when a cashier opened the back office; it now has a **Back to Home** button.

## 0.4.0 — 2026-12-10 · Phase 3: Kitchen
### Added
- **Kitchen** screen for the cook: counters for Patty, Bacon, Fries, Box of Fries, Chicken Fries, Tenders, Mac, Chicken Fillet, plus every drink; one tap per item made (oldest order first), Undo, Clear all, "Up next" order list; pre-orders join the queue 20 minutes before pick-up.
- **Admin → Kitchen counts** to edit what the cook counts per menu item.
### Changed
- POS top-right button goes to Kitchen; Kitchen's goes back to POS. Transactions opens from Home only.

## 0.3.3 — 2026-12-10
### Added
- Large **Connect printer** prompt on the counter iPad when the POS opens (or the printer drops) without a printer, with "Not now".

## 0.3.2 — 2026-12-10
### Added
- **Save** (no receipt) button beside **Save & print** in Store mode. Grab orders always print.
### Changed
- The app opens on the POS after a relaunch.
- The POS goes back to Store after every order and after a restart.

## 0.3.1 — 2026-12-10 · Field-test fixes
### Changed
- Void now has two choices: **Customer cancelled** (kept, struck out, not counted) or **Entered by mistake** (deleted completely).
- Smaller order numbers in Transactions; main-menu logo uses the crown from "home screen logo.png".
### Fixed
- Picking the printer again after Bluefy restarted dropped the connection; stuck connection attempts piled up. Added **Forget printer**.
- Leaving a screen with no internet could crash Bluefy; the POS now shows a no-internet banner and stays put.

## 0.3.0 — 2026-12-10 · Phase 2: Admin
### Added
- Back-office screens: **Menu & prices** (items, options, add-ons, order, On Grab, prices starting now or on a future date, price history, Grab price helper), **Recipes** (menu recipes and sub-recipes, missing amounts flagged), **Ingredients** (unit, edible yield), **Receipt** (header/footer with live preview and test print).

## 0.2.2 — 2026-12-10
### Added
- Grab prices for the new coffees (Mocha Latte ₱130, Choco Banana, Banana Frappe, Avocado Frappe ₱155).
### Changed
- Home-screen (Add to Home Screen) icon made from "home screen logo.png".
### Fixed
- Releases were not going live: Vercel blocked deploys from an unrecognised git author.

## 0.2.1 — 2026-12-10 · UI refresh
### Added
- Shake, Smoothie and Coffee as items with flavour options; 3 new smoothies and 4 new coffees.
- **Transactions** screen (was "Orders"): headline total, Store and Grab (Grab shown after its 23% commission), day/week/month picker.
- Brand passcode screen (Full Banner) and home logo.
### Changed
- Warm, softer colour theme (Store blue, Grab sage); bigger Home button on every screen; option picker stays open for several taps.
- Renamed Chick n' Fries and Chick n' Mac; light printer badge with a coloured dot.

## 0.2.0 — 2026-12-10 · Phase 1: POS
### Added
- **POS**: categories, option picker, cart, Store/Grab switch with GF- numbers, pick-up time, cash and change, save & print (never saves twice).
- Orders screen: list per day, reprint, void with reason, end-of-day summary.
- One printer connection per iPad shared by every screen, with automatic retry.

## 0.1.0 — 2026-12-09 · Phase 0: Foundations
### Added
- Project set-up, staff/admin passcodes, installable home-screen app.
- Database: menu with Store and Grab prices, ingredients, recipes, purchases, orders, print queue.
- Menu, prices, recipes and purchases loaded from the shop's spreadsheets.
- Receipt printing through a print queue to the JP58H Bluetooth printer (via Bluefy on the iPad), with the logo and big GF- number.
