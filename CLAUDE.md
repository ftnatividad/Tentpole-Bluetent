# Tentpole — Blue Tent Burgers & Shakes information system

Bespoke, web-hosted POS + costing/finance dashboard + kitchen Kanban for ONE small restaurant
(Baguio City, Philippines). Staff/management only. No customer-facing screens. No user accounts (two shared passcodes: staff and admin).
Cash only (payment method is NOT recorded). Currency PHP. Timezone Asia/Manila (store UTC, display Manila).
Operating hours 12:00–18:00, Monday–Saturday (Sunday closed).
Devices: iPad Air 3 (counter + kitchen screen), iPhones (11 Pro Max, 13 Pro, 16). Safari/iPadOS — NO Web Bluetooth. Printer: generic 58 mm Bluetooth JP58H (shows as "JP58H-UB"), BLE confirmed by owner test → print target A (Web Bluetooth via the Bluefy browser on the counter iPad).

## Read first (in this order)
1. docs/DECISIONS.md   — locked stack, business rules, data model, OPEN QUESTIONS. Source of truth.
2. docs/ROADMAP.md     — phased build order with checkboxes. Update it at the end of every session.
3. docs/DATA_NOTES.md  — what is in /data and the known problems in it.
4. docs/source/PROJECT_OVERVIEW.md — owner's original project document (background, workflow).
5. docs/PRINTER_TEST.md — owner's printer compatibility test and print-target decision.

## Stack (LOCKED — do not change without asking the owner)
Next.js (App Router) + TypeScript + Tailwind · PostgreSQL on Supabase (DB + file Storage only)
· Drizzle ORM + SQL migrations in /db/migrations · Vercel hosting · installable PWA for tablets.
The browser NEVER talks to the database directly; all DB access is server-side (route handlers / server actions).

## Non-negotiables
- Tablet-first (iPad Air 3, Safari), big touch targets, works on iPhones. Fast order entry is the #1 priority.
- Printing always goes through the print_job queue (see DECISIONS.md §1a). Never assume the browser can talk to the printer.
- UI theme: warm tonal surfaces (`canvas`/`card`/`sunken`), Store = `store` blue, Grab = `grab` sage (tokens in `src/app/globals.css`). Soft tonal edges, no hard dark borders.
- Add-ons (extra cheese etc.) are separate fixed-price products. No discounts, no free items, no payment-method field.
- Grab and Store prices are independent, hand-set numbers. Never compute one from the other in code.
- Money: integer centavos in the DB (or numeric(12,2)); never floats. Round only at display.
- Prices are per variant AND per channel (Store / Grab), effective-dated. Never hardcode prices.
- Channel is a switchable toggle at any time (not a first step). Grab mode REQUIRES a "GF-" booking number.
- Sales rows snapshot the unit price used at time of sale. Historical reports must not change when prices change.
- No live inventory counting. Track purchases, recipe cost, sales, profit only.
- Anything the owner might edit (menu, prices, ingredients, recipes, costs, photos) is DATA with an admin screen, not code.
- Every calculation involving money, yield %, unit conversion, or COGS gets an automated test.
- Incomplete cost data is normal right now: show "cost incomplete" flags instead of wrong numbers or crashes.

## Commands (keep current)
Repo root = this folder (`bluetent/`). Node 22+ (installed: Node 26 LTS). Next.js 16 — read `node_modules/next/dist/docs/` before using an API (e.g. middleware is now `src/proxy.ts`; Cache Components is on, so request data like `cookies()`/`searchParams` must sit inside `<Suspense>`).
- `npm install` — install dependencies
- `npm run dev` — dev server (http://localhost:3000); needs `.env.local` (copy `.env.example`)
- `npm run build` / `npm start` — production build / serve
- `npm test` — vitest unit tests (`tests/`); `npm run test:watch`
- `npm run typecheck` — `next typegen` + `tsc --noEmit`
- `npm run lint` — eslint
- `npm run db:generate -- --name <change>` — create a SQL migration in `db/migrations/` from `src/server/db/schema/`
- `npm run db:migrate` — apply migrations to `DATABASE_URL` (use the Supabase session-pooler/direct URI)
- `npm run db:seed -- --dry-run` — build the seed from /data + workbook and write `docs/SEED_REPORT.md` (no DB)
- `npm run db:seed` — load it into the DB (idempotent; never overwrites existing rows; logs to `import_log`)
- `npm run logo:build` — regenerate the receipt logo raster from `assets/logo/receipt logo.png`
- `npm run brand:build` — regenerate the passcode-screen banner, home logo and home-screen/PWA icons from `assets/logo/`

## Code map
- `src/lib/` pure logic (kitchen board/tick queue, admin helpers: new IDs, price start dates, recipe loop check; money, pricing, cart, pos-menu, orders/day summary, business dates, settlement, receipt layout/ESC-POS) — unit-tested
- `src/lib/print/printer-store.ts` the one printer connection per tab (shared by POS, Orders, Printer pages) + agent loop
- `src/server/` server-only: `db/` (Drizzle schema + lazy client), `auth/`, `menu.ts` (menu + price book), `orders.ts` (create/void/reprint/day), `admin/` (menu + costing admin services), `print/queue.ts`, `http.ts` (route wrapper; throw `HttpError` from `errors.ts` for staff-visible errors)
- `src/app/` pages (`/pos`, `/orders` = "Transactions" (today only), `/admin/analytics` (day/week/month/year charts), `/kitchen` (cook's counters), `/print-agent`, `/admin` hub → `/admin/menu|recipes|ingredients|kitchen|receipt` with shared kit `src/app/admin/ui.tsx`; shared `HomeButton`, `PrinterBadge` in `src/components/`; theme tokens in `globals.css`) + route handlers (`/api/admin/menu|costing|receipt` — one POST per area with an `action` field, returns fresh data; `/api/kitchen`, `/api/menu`, `/api/orders`, `/api/orders/void|reprint`, `/api/print-jobs/*`); `src/proxy.ts` is the passcode gate (admin-only: `/admin`, `/api/admin`)
- `scripts/seed/` seed (pure `build.ts` → `write.ts`); `scripts/logo-to-raster.ts`

## Working agreements
- Every release that changes the app gets an entry in `CHANGELOG.md` (Added / Changed / Fixed, plain language), a version bump in `package.json`, and a git tag `vX.Y.Z` pushed with it. Phases bump the minor version, fixes the patch.
- Start each phase in plan mode; propose, get approval, then build in small vertical slices.
- Commit often with clear messages. Keep secrets in .env.local only (never commit).
- When a decision changes, update docs/DECISIONS.md in the same change.
- If something in the data or docs contradicts itself, ask the owner — do not guess.
