# Roadmap (update checkboxes at the end of every session)

Order is chosen so the POS is usable as early as possible (the old POS, Kyte, no longer works).

## Phase 0 — Foundations (1–2 sessions)
- [x] Get owner's printer test result → Target A (direct BLE via Bluefy), recorded in DECISIONS.md §1a
- [x] Create repo (git init in bluetent/), Next.js 16 app, Drizzle, `.env.example`
- [x] **Owner:** create Supabase dev project + GitHub repo + Vercel project; fill `.env.local` and Vercel env vars; run `npm run db:migrate` and `npm run db:seed`; deploy to Vercel
- [x] Two-passcode gate (staff / admin) + PWA manifest/icons + keep-awake (tested locally)
- [x] PWA install on the real iPad Air 3 (owner, Dec 2026)
- [x] Schema + first migration (`db/migrations/0000_init.sql`)
- [x] Seed script with dry-run report (docs/SEED_REPORT.md); tested against real /data
- [x] Seed applied to the Supabase dev DB
- [x] Printing spike, software side: receipt layout, ESC/POS encoder, logo raster, print_job queue API, `/print-agent` page with Web Bluetooth transport
- [x] **Printing spike on hardware** (owner, Dec 2026): connect, logo, GF- number, alignment, iPhone→iPad printing pass with default BLE settings. Auto-reconnect after a Bluefy restart did not work (addressed in Phase 1, see DECISIONS §1a)
- [x] Fill in the Commands section of CLAUDE.md

## Phase 1 — POS MVP (the "can sell tomorrow" milestone)
- [x] Channel toggle (Store/Grab), instant reprice; Grab requires GF- number (top bar turns green in Grab mode)
- [x] Menu grid by category; item opens option picker (Single/Double/…); quantity; cart (draft kept on the device if the page reloads)
- [x] Save order (idempotent, client UUID) -> print_job -> receipt prints; daily order number; server re-prices every order and refuses it if prices changed; off-hours/Sunday orders allowed (§2.12a)
- [x] Printer connection embedded in the POS/Orders pages on the Bluefy iPad; tries to reconnect the remembered printer by itself; one-tap Connect otherwise
- [x] Add-ons as separate order lines with fixed prices: supported (an "Add-ons" category appears as soon as BX products exist). **Waiting on the owner's add-ons list** (§7.4); entering them comes with the Phase 2 admin
- [x] Orders screen: list per day, reprint (marked REPRINT), void with reason
- [x] End-of-day summary (total sales, order count, average, by channel incl. Grab net, voided count, items sold)
- [x] Tests for cart, pricing/channel, day summary, receipt; order service checked against the dev DB in a rolled-back transaction
- [x] Owner UI review (2026-12): warm/pastel theme, picker stays open for repeat taps, Transactions screen (day/week/month, Grab shown after 23% commission), beverage option groups + 7 new drinks, Chick n' renames, passcode banner + home-screen icon
- [x] Grab prices for Mocha Latte, Choco Banana, Banana Frappe, Avocado Frappe (₱130 / ₱155 / ₱155 / ₱155)
- [x] **Owner:** Phase 1 field test run (Dec 2026) — results in docs/PRINTER_TEST.md
- [x] Field-test fixes: void = "Customer cancelled" (kept, struck out) or "Entered by mistake" (deleted); smaller order numbers; reconnect no longer drops the printer when it is picked again after a Bluefy restart, stale connection attempts are cancelled, "Forget printer" button; POS shows a no-internet banner and Home/Transactions stay put while offline (leaving the page offline crashed Bluefy)
- [x] **Owner:** re-test (Dec 2026): connection much more stable; manual reconnect reliable; no auto-reconnect after an app/printer restart (accepted for now: tap Connect printer each opening)
- [x] POS refinements: app (re)launch opens the POS; Store is the default after every order and after a restart; Store mode gets a "Save" (no receipt) button next to "Save & print"; on the Bluefy iPad a large "Connect printer" prompt appears when the POS opens (or the printer drops) without a printer, with "Not now"

## Phase 2 — Admin: management edits their own data
- [x] Menu items & options: add/edit/hide, sort order (↑/↓), On Grab; add-ons (BX ids); product IDs assigned automatically, never changed (`/admin/menu`)
- [ ] Photos per item — skipped for now by the owner (2026-12); needs a Supabase Storage key when wanted
- [x] Grab-price helper: Store × (1 + markup %), rounded to ₱5; only fills the box; markup remembered (default 30%)
- [x] Prices start "now" or on a future date (00:00 Manila); never back-dated; scheduled prices can be cancelled before they start; full price history shown
- [x] Ingredients & packaging (unit, edible yield %), sub-recipes (batch yield, lines, loop check), menu recipes/BOM (amount, ×, copy from another option); blank amounts flagged (`/admin/ingredients`, `/admin/recipes`). Brand packs (SKUs) and costs come with Phase 4
- [ ] **Owner:** fill in the missing recipe amounts and sub-recipe batch yields flagged in Recipes (needed for costing in Phase 4)
- [x] Receipt settings: header/footer (4 × 32 chars) with live preview and test print (`/admin/receipt`)

## Phase 3 — Kitchen Kanban
- [x] Kitchen components (Patty, Bacon, Fries, Box of Fries, Chicken Fries, Tenders, Mac, Chicken Fillet) with counts per menu option, drafted from the BOM by the owner's rules; editable in Admin → Kitchen counts
- [x] Cook-only screen (`/kitchen`, owner 2026-12: no assembler section): big counters of what is left to make plus drinks; one tap = one made and sent off (oldest order first); Undo; Clear all; "Up next" order list
- [x] FCFS queue + pre-orders by pick-up time minus 20 min
- [x] Navigation: POS top-right → Kitchen, Kitchen top-right → POS; Transactions only from Home
- [ ] **Owner:** check the counts in Admin → Kitchen counts (draft: Chicken Sandwich has 1 Fries), then use the Kitchen screen in service

## v0.5.0 — Tentpole (2026-12-11)
- [x] App named **Tentpole**; README without setup steps (setup guide in docs/SETUP.md); CHANGELOG.md + version tags per release
- [x] Home: name beside the logo, striped band, square tiles; Admin → **Back office** button at the bottom
- [x] Back office → **Analytics** (day/week/month/year, Store/Grab bars by hour/day/month, best sellers)
- [x] Transactions = today only; "Back to Home" on the passcode screen when the back office asks for the admin passcode

## v0.5.1 — Receipt revisions (2026-12-12)
- [x] Receipt TOTAL double width + double height; optional Dine-in / Take-out (Store) printed where Grab shows GF-

## Phase 4 — Purchases & costing
- [ ] Purchase entry (receipt and wet-market/no-receipt), merchant normalization, Business/Household tag
- [ ] Unit conversion to g/mL/piece; edible yield %; effective ingredient cost with manual override
- [ ] Sub-recipe batch cost, menu item COGS and margin by channel; "cost incomplete" flags
- [ ] Tests for all cost math

## Phase 5 — Dashboard
- [ ] Daily sales, top items, units/revenue by product, channel performance, average order value
- [ ] Last 30 days finances, estimated profit, purchases vs sales, expense breakdown and monthly trend
- [ ] Grab receivable / settlement view
- [ ] Kyte CSV importer for the 12-month history in /data (no post-2026-09-20 export exists; dashboards show that gap) and historical data shown alongside new data
- [ ] Calibrate Grab net revenue with a payout statement

## Phase 6 — Exports, backups, hardening
- [ ] Export by year/quarter/custom range (CSV/XLSX) for local archives; "Export everything"
- [ ] Automated backups verified by a test restore
- [ ] Error logging, empty/failed-state handling, performance check on iPad Air 3
- [ ] (Nice-to-have) offline order queue using the idempotent order API
- [ ] Owner handover notes: how to edit menu, update costs, restore a backup
