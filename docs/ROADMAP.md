# Roadmap (update checkboxes at the end of every session)

Order is chosen so the POS is usable as early as possible (the old POS, Kyte, no longer works).

## Phase 0 — Foundations (1–2 sessions)
- [x] Get owner's printer test result → Target A (direct BLE via Bluefy), recorded in DECISIONS.md §1a
- [x] Create repo (git init in bluetent/), Next.js 16 app, Drizzle, `.env.example`
- [ ] **Owner:** create Supabase dev project + GitHub repo + Vercel project; fill `.env.local` and Vercel env vars; run `npm run db:migrate` and `npm run db:seed`; deploy to Vercel
- [x] Two-passcode gate (staff / admin) + PWA manifest/icons + keep-awake (tested locally)
- [ ] PWA install on the real iPad Air 3 (Add to Home Screen; check screen stays awake)
- [x] Schema + first migration (`db/migrations/0000_init.sql`)
- [x] Seed script with dry-run report (docs/SEED_REPORT.md); tested against real /data
- [ ] Seed applied to the Supabase dev DB (blocked on the owner step above)
- [x] Printing spike, software side: receipt layout, ESC/POS encoder, logo raster, print_job queue API, `/print-agent` page with Web Bluetooth transport
- [ ] **Printing spike on hardware**: run the checklist in docs/PRINTER_TEST.md from the real iPad (Bluefy) to the real JP58H; record the results
- [x] Fill in the Commands section of CLAUDE.md

## Phase 1 — POS MVP (the "can sell tomorrow" milestone)
- [ ] Channel toggle (Store/Grab), instant reprice; Grab requires GF- number
- [ ] Menu grid by category; item opens option picker (Single/Double/…); quantity; cart
- [ ] Save order (idempotent, client UUID) -> print_job -> receipt prints (GF- number on top for Grab; logo; one copy); daily order number; Sundays closed
- [ ] Add-ons as separate order lines with fixed prices
- [ ] Today's orders list: reprint, void with reason
- [ ] End-of-day summary (total sales, order count, by channel)
- [ ] Tests for pricing/channel logic. Field test during real service

## Phase 2 — Admin: management edits their own data
- [ ] Menu items & variants: add/edit/deactivate, photos, sort order, Grab availability; add-ons (BX ids)
- [ ] Optional Grab-price helper (markup % rounded to nearest 5, always overwritable)
- [ ] Prices with effective dates (never overwrite history)
- [ ] Ingredients, packaging, sub-recipes, BOM editors
- [ ] Receipt settings (header/footer)

## Phase 3 — Kitchen Kanban
- [ ] Kitchen component definitions per variant
- [ ] Draft component definitions from menu_bom.csv; owner reviews in admin
- [ ] ONE shared iPad screen: Cook section (component counts, tick off) and Assembler section (build list)
- [ ] FCFS queue + pre-order pick-up time ordering
- [ ] Runs on a dedicated tablet; layout can later split across windows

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
