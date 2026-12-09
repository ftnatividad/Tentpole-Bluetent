# Printer test (owner, ~10 minutes) — decides how receipts print

Why: iPad/iPhone cannot connect to many cheap Bluetooth thermal printers. We need to know which kind the JP58H is. Results go in the table at the bottom and into DECISIONS.md §1a.

## You need
- The JP58H charged, loaded with paper, switched on
- The iPad Air 3 (and optionally an iPhone)
- (Optional) any Android phone, even an old one

## Test 1 — Does the iPad see the printer at all? (Bluetooth Low Energy)
1. Install a free Bluetooth scanner app from the App Store, e.g. "LightBlue" or "nRF Connect".
2. Turn the printer on, open the app, and tap Scan.
3. Look for a device named like the printer (often "JP58H", "JP-58H" or similar).
   - Appears -> it supports BLE. Tap it, and note whether it shows services/characteristics. Take a screenshot.
   - Does not appear -> it is almost certainly classic-Bluetooth only (iOS can't use it).

## Test 2 — Does a ready-made iOS printer app print to it?
1. Install any free "Bluetooth thermal printer" app for iPad/iPhone from the App Store.
2. Try to connect and print a test page.
3. Note the app name and whether it worked.

## Test 3 — Android check (only if available)
1. Install the free "RawBT" app (or any Bluetooth printer app) on the Android phone.
2. Pair the JP58H in Android Bluetooth settings, then print a test page.
3. Note whether it worked. If yes, an Android device can act as the shop's "print agent".

## Report back
| Test | Result (works / not found / failed) | Notes / screenshot |
|---|---|---|
| 1 BLE scan on iPad | works| JP58H-UB displayed|
| 2 iOS printer app | works| iPad and iPhone works|
| 3 Android print | works| |

**Decision:** Target A (direct BLE). See DECISIONS.md §1a.

## Spike checklist (on the real hardware, after Supabase is set up)
1. On the counter iPad, install **Bluefy** (App Store), open the app URL, unlock with the staff passcode, go to **Printer**.
2. Tap **Connect printer** and pick "JP58H-UB". Write down the service/characteristic line shown under "Target".
3. Tap **Test print (Grab)** and **Test print (Store)**. Check that:
   - the logo prints
   - "GRAB" and the GF- number are big at the top
   - the 32-character columns line up
   - only one copy prints
4. If output is garbled or cut off, open "Bluetooth settings": lower the chunk size (try 50, then 20) or raise the delay (try 50 ms).
5. Switch the printer off and tap Test print. The job should show an error and retry. Switch it on: it should print once.
6. From an iPhone (Safari), tap Test print: the receipt should come out of the printer connected to the iPad.

| Spike check | Result | Notes |
|---|---|---|
| Connect + characteristic found | | |
| Logo, GF- number, alignment | | |
| Chunk size / delay that works | | |
| Printer off → recovers, prints once | | |
| iPhone order prints via iPad | | |

## What the results mean
- Test 1 or 2 works -> Target A (direct BLE) is possible. Claude Code will build and verify it.
- Only Test 3 works -> Target B: keep the JP58H, add one always-on Android device as print agent.
- Nothing works -> Target C: replace the printer with an iOS-friendly (BLE or Wi-Fi) 58 mm model before go-live.
