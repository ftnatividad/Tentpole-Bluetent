# Blue Tent Burgers & Shakes — information system

This folder is the whole app: the POS, the printer page, and later the kitchen screen, admin and dashboard.
This guide gets it running, first on this PC and then on the internet, step by step. You don't need to be a programmer.
Copy and paste the commands exactly.

> **Plain-language glossary**
> - **Supabase** — the online database: where menus, prices, orders and purchases are stored.
> - **Vercel** — the online host: it runs the app so the iPad and iPhones can open it with a web address.
> - **GitHub** — online storage for the app's code. Vercel picks up new versions from it automatically.
> - **PowerShell** — the Windows window where you type commands.
> - **`.env.local`** — a small private settings file on this PC with passwords in it. It is never uploaded or shared.
> - **Migrate** — create the empty tables in the database.
> - **Seed** — fill those tables with the menu, prices, recipes and purchases from the `data` folder.

---

## Part 1 — Get the database address from Supabase (5 minutes)

The app needs your Supabase project's **connection string**: a long address that includes the database password.

1. Go to https://supabase.com/dashboard and open your project.
2. **Make sure you know the database password.** It was set when you created the project, which is not your Supabase login password. If you don't remember it, or it has symbols like `@ # / ? %` in it:
   - Go to **Project Settings** (gear icon, bottom left) → **Database** → **Reset database password**.
   - Choose a long password made of **letters and numbers only** (symbols break the address).
   - Save it in your password manager.
3. Click the **Connect** button at the top of the project page. A window shows several connection strings. You need **two**:
   - **Session pooler**: used from this PC (Part 3). It looks like
     `postgresql://postgres.abcdefghijkl:[YOUR-PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres`
   - **Transaction pooler**: used by Vercel (Part 6). Same address but ending in **`:6543/postgres`**.
   (Don't use "Direct connection". It often doesn't work on home internet.)
4. In each one, replace `[YOUR-PASSWORD]` (square brackets included) with the database password.
5. While you're here, note the **region** shown in the project settings (for example *Southeast Asia (Singapore)*). You need it in Part 6.

## Part 2 — Create the private settings file `.env.local` (5 minutes)

1. Open the `bluetent` folder in File Explorer.
2. Find the file `.env.example`. Copy it and paste it in the same folder, then rename the copy to exactly **`.env.local`**.
   - Windows hides file extensions by default. If you can't rename it properly, in File Explorer click **View → Show → File name extensions**.
3. Open `.env.local` with Notepad (right-click → Open with → Notepad) and fill in the four lines:

   | Line | What to put |
   |---|---|
   | `DATABASE_URL=` | The **Session pooler** address from Part 1, with your password in it |
   | `SESSION_SECRET=` | A random 40-character code (see below). It signs the "logged in" cookie; nobody needs to remember it |
   | `STAFF_PASSCODE=` | The number staff type to open the POS and printer page (4+ digits, e.g. `482193`) |
   | `ADMIN_PASSCODE=` | A different number, for management only (menu, prices, costs, exports) |

   To make a `SESSION_SECRET`, open PowerShell (Part 3, step 1) and paste this. It prints a random code to copy into the file:
   ```powershell
   -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 40 | % { [char]$_ })
   ```
4. Save and close Notepad. **Never send this file to anyone or post it online.**

> The passcodes are stored in the database (scrambled) the first time you run the seed (Part 3). Changing them in `.env.local` later does not change them in the app; that will be done from the admin screen.

## Part 3 — Set up the database and try the app on this PC (10 minutes)

1. **Open PowerShell in the project folder:** in File Explorer, open the `bluetent` folder, click the address bar at the top, type `powershell` and press Enter. A blue/black window opens already inside the folder.
   - If you get "npm is not recognized", close the window and open a new one (Node.js was installed recently).
2. **Install the app's building blocks.** This downloads them into a `node_modules` folder; it takes a minute or two:
   ```powershell
   npm install
   ```
3. **Create the tables in Supabase:**
   ```powershell
   npm run db:migrate
   ```
   The last line should say the migrations were applied. In Supabase, **Table Editor** now shows about 20 empty tables.
4. **Load the menu, prices, recipes and purchases:**
   ```powershell
   npm run db:seed
   ```
   This prints a table of counts and updates `docs/SEED_REPORT.md`, which lists everything in the data that needs your review.
   Running it again is safe: it never overwrites existing data.
5. **Start the app on this PC:**
   ```powershell
   npm run dev
   ```
   Open http://localhost:3000 in your browser and enter the staff passcode. Leave the PowerShell window open while you use it.
   Press **Ctrl + C** in that window to stop the app.

**If something fails:**
- `password authentication failed`: the password in `DATABASE_URL` is wrong. Redo Part 1 step 2.
- `ENOTFOUND` / `getaddrinfo` / timeout: you probably used the "Direct connection" address. Use the **Session pooler** one.
- `DATABASE_URL is not set`: the file isn't named exactly `.env.local` or isn't in the `bluetent` folder.

## Part 4 — Save your name for Git (1 minute, once)

Git keeps a history of every change to the app (like "track changes"), and each saved change is labelled with a name and email.
Use your own name and an email you're happy to show on GitHub.
For the email, GitHub can give you a private "noreply" address: github.com → Settings → Emails.
```powershell
git config --global user.name "Your Name"
```
```powershell
git config --global user.email "you@example.com"
```

## Part 5 — Put the code on GitHub (10 minutes)

Vercel takes the app from GitHub, and every time new code is pushed to GitHub, Vercel updates the live app by itself.

1. Sign in at https://github.com (create a free account if you don't have one).
2. Click **+** (top right) → **New repository**.
   - Name: `bluetent`
   - Select **Private** (important: the data folder contains your business records)
   - Do **not** tick "Add a README" or any other option
   - Click **Create repository**
3. GitHub shows a page with an address like `https://github.com/YOUR-NAME/bluetent.git`. Copy it.
4. In PowerShell, in the `bluetent` folder, run these one at a time (replace the address with yours):
   ```powershell
   git add -A
   ```
   ```powershell
   git commit -m "Phase 0: foundations"
   ```
   ```powershell
   git remote add origin https://github.com/YOUR-NAME/bluetent.git
   ```
   ```powershell
   git push -u origin main
   ```
   The first push opens a browser window asking you to sign in to GitHub. Approve it.
5. Refresh the GitHub page: your files are there. `.env.local` is deliberately **not** uploaded.

(After this, Claude Code can commit and push future changes for you.)

## Part 6 — Put the app online with Vercel (10 minutes)

1. Go to https://vercel.com/dashboard → **Add New… → Project**.
2. Connect your GitHub account if asked, then click **Import** next to `bluetent`.
3. On the setup page:
   - **Framework Preset:** Next.js (detected automatically)
   - **Root Directory:** leave as it is (`./`)
   - Open **Environment Variables** and add the same four names as in `.env.local`, with one difference:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | The **Transaction pooler** address (the one ending in `:6543/postgres`) with your password |
   | `SESSION_SECRET` | Same as in `.env.local` |
   | `STAFF_PASSCODE` | Same as in `.env.local` |
   | `ADMIN_PASSCODE` | Same as in `.env.local` |

4. Click **Deploy** and wait 1–2 minutes. Vercel gives you an address like `https://bluetent-xxxx.vercel.app`. That is the app.
5. **Make it fast from Baguio.** In the Vercel project → **Settings → Functions → Function Region**, pick the region closest to your Supabase region (for Supabase Singapore, choose **Singapore (sin1)**). Save, then go to **Deployments** → the latest one → **⋯ → Redeploy**.
   (By default Vercel runs in the USA, so every tap would cross the Pacific twice.)

## Part 7 — Install on the iPad and iPhones (5 minutes per device)

1. On the iPad, open **Safari** and go to your Vercel address.
2. Enter the staff passcode.
3. Tap the **Share** button → **Add to Home Screen** → **Add**. The Blue Tent icon now opens the app full-screen like a normal app.
4. To keep the screen on during service: iPad **Settings → Display & Brightness → Auto-Lock → Never** (the app also tries to keep it awake itself).
5. Do the same on each iPhone.

## Part 8 — Connect the receipt printer (15 minutes)

iPad Safari cannot talk to Bluetooth printers, so the counter iPad prints using the free **Bluefy** browser.

1. On the counter iPad, install **Bluefy – Web BLE Browser** from the App Store.
2. Open Bluefy, go to your Vercel address, enter the staff passcode, and tap **Printer**.
3. Turn the JP58H on and tap **Connect printer**. Choose **JP58H-UB** from the list.
4. Tap **Test print (Grab)**, then work through the checklist in [docs/PRINTER_TEST.md](docs/PRINTER_TEST.md) and fill in the results table. Tell Claude Code what happened.

Keep that Bluefy page open on the counter iPad. Receipts from the iPhones print through it.

---

## Everyday commands (for reference)

| Command | What it does |
|---|---|
| `npm run dev` | Run the app on this PC at http://localhost:3000 |
| `npm test` | Run the automatic checks (money, prices, dates, receipts) |
| `npm run db:seed -- --dry-run` | Re-check the data files and rewrite `docs/SEED_REPORT.md` without touching the database |
| `npm run db:migrate` | Apply database changes that come with new versions of the app |

More technical detail for developers is in `CLAUDE.md`. Business rules and decisions are in `docs/DECISIONS.md`. The build plan is in `docs/ROADMAP.md`.
