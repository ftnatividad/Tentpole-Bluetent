# Tentpole

**Tentpole** is the point-of-sale and back-office system built for **Blue Tent Burgers & Shakes**, a family-run
burger and shake shop at 58 Siapno Road, Pacdal, Baguio City. It runs in the browser on the shop's iPad and the
staff's iPhones, and is installed to the home screen like an app.

## What it does

| Area | For | What it does |
|---|---|---|
| **POS** | Cashier | Fast order entry, Store and GrabFood prices, GF- booking numbers, pick-up times, cash change, Save or Save & print |
| **Kitchen** | Cook | Live counters of what to make (patties, bacon, fries, tenders…) and drinks; tap once per item made |
| **Transactions** | Cashier | Today's orders and totals, reprint a receipt, cancel or delete an order |
| **Printer** | Counter iPad | Connects the 58 mm Bluetooth receipt printer; receipts from every device print there |
| **Back office** | Owners | Analytics (day, week, month, year), menu and prices, recipes, ingredients, kitchen counts, receipt text |

Coming next: purchases and costing (profit per item), a profit dashboard, exports and backups.

## Built with

Next.js and TypeScript · Tailwind CSS · PostgreSQL on Supabase · Drizzle ORM · hosted on Vercel.
Two shared passcodes: staff (POS, kitchen, transactions, printer) and admin (back office).

## Project records

- [CHANGELOG.md](CHANGELOG.md): every release, addition and fix, newest first
- [docs/ROADMAP.md](docs/ROADMAP.md): build phases and what is done
- [docs/DECISIONS.md](docs/DECISIONS.md): business rules and design decisions
- [docs/PRINTER_TEST.md](docs/PRINTER_TEST.md): printer field tests

Private software for Blue Tent Burgers & Shakes.
