# Printer test (owner, \~10 minutes) — decides how receipts print

Why: iPad/iPhone cannot connect to many cheap Bluetooth thermal printers. We need to know which kind the JP58H is. Results go in the table at the bottom and into DECISIONS.md §1a.

## You need

* The JP58H charged, loaded with paper, switched on
* The iPad Air 3 (and optionally an iPhone)
* (Optional) any Android phone, even an old one

## Test 1 — Does the iPad see the printer at all? (Bluetooth Low Energy)

1. Install a free Bluetooth scanner app from the App Store, e.g. "LightBlue" or "nRF Connect".
2. Turn the printer on, open the app, and tap Scan.
3. Look for a device named like the printer (often "JP58H", "JP-58H" or similar).

   * Appears -> it supports BLE. Tap it, and note whether it shows services/characteristics. Take a screenshot.
   * Does not appear -> it is almost certainly classic-Bluetooth only (iOS can't use it).

## Test 2 — Does a ready-made iOS printer app print to it?

1. Install any free "Bluetooth thermal printer" app for iPad/iPhone from the App Store.
2. Try to connect and print a test page.
3. Note the app name and whether it worked.

## Test 3 — Android check (only if available)

1. Install the free "RawBT" app (or any Bluetooth printer app) on the Android phone.
2. Pair the JP58H in Android Bluetooth settings, then print a test page.
3. Note whether it worked. If yes, an Android device can act as the shop's "print agent".

## Report back

|Test|Result (works / not found / failed)|Notes / screenshot|
|-|-|-|
|1 BLE scan on iPad|works|JP58H-UB displayed|
|2 iOS printer app|works|iPad and iPhone works|
|3 Android print|works||

**Decision:** Target A (direct BLE). See DECISIONS.md §1a.

## Spike checklist (on the real hardware, after Supabase is set up)

1. On the counter iPad, install **Bluefy** (App Store), open the app URL, unlock with the staff passcode, go to **Printer**.
2. Tap **Connect printer** and pick "JP58H-UB". Write down the service/characteristic line shown under "Target".
3. Tap **Test print (Grab)** and **Test print (Store)**. Check that:

   * the logo prints
   * "GRAB" and the GF- number are big at the top
   * the 32-character columns line up
   * only one copy prints
4. If output is garbled or cut off, open "Bluetooth settings": lower the chunk size (try 50, then 20) or raise the delay (try 50 ms).
5. Switch the printer off and tap Test print. The job should show an error and retry. Switch it on: it should print once.
6. From an iPhone (Safari), tap Test print: the receipt should come out of the printer connected to the iPad.

|Spike check|Result|Notes|
|-|-|-|
|Connect + characteristic found|pass|connection successful|
|Logo, GF- number, alignment|pass|Grab numbers in practice are only a maximum of three digits. The 9-digits may only be for demonstrative purposes, so nothing worth mentioning. Font size good, logo size good.|
|Chunk size / delay that works|pass|default settings work|
|Printer off → recovers, prints once|50/50|when both Bluefy and the printer are off, switching both of them on does not auto reconnect. the app does not persist to seek a signal. On the other hand while both are powered and connected, restarting the printer only proved successful in auto-reconnecting. In conclusion, when the apps in the iPad is completely shut off, users will have to manually connect the printer again.|
|iPhone order prints via iPad|pass|the iPad link works with a phone not connected to the printer|

## Phase 1 field test (POS, after the new version is deployed)

On the counter iPad, open the app in **Bluefy** → **POS**. On an iPhone, open it in Safari → **POS**.

1. iPad top bar: tap **Connect printer** if it is red, pick JP58H-UB. It should turn to "Printer ready".
2. Close Bluefy completely and open it again → POS. Does it say "Printer ready" (or "Reconnecting…" then ready) by itself, or do you need to tap Connect printer? Either is OK; note which.
3. Store order on the iPad: add a Triple burger (option picker), 2 shakes → **Save \& print**. Receipt prints once, says "Cash".
4. Tap **Grab**: the bar turns green and the prices change. The 8oz Americano shows "Not on Grab". Saving without a GF- number is blocked. Enter 3 digits → save → big GF- number on top, "Paid via Grab".
5. From the iPhone, save an order → it prints at the iPad.
6. **Orders**: tap an order → **Reprint** (prints "REPRINT") and **Void…** with a reason → it shows VOIDED and leaves the totals.
7. Turn on airplane mode on the iPhone, tap Save → it says not saved. Turn it off, tap Save again → saved once (one receipt, one order number).

|Phase 1 check|Result|Notes|
|-|-|-|
|1 Connect from POS|pass|iPhone to iPad success|
|2 After Bluefy restart (auto / one tap)|fail|not only does it not auto connect, it fails to connect at all through manual setting. the only way to connect the printer is to have Bluefy running then restart the printer. one instance where it repeatedly connected and disconnected on its own. tapping the reconnect while at the ordering screen seemed to not do anything, but then again, even tapping and attempting reconnection through the printer screen did not fix it. a hard restart on the printer and app only fixes it, but even that is not 100%.|
|3 Store order prints|pass with issues|as long as the printer is connected, it is successful. However the connectivity may have seem to gotten worse compared to the previous live release.|
|4 Grab mode, GF- required, prices|pass|working|
|5 iPhone order prints at iPad|pass|working|
|6 Reprint + void|pass with issues|as long as the connectivity issues are absent and |
|7 No connection → save once|fail|switching wifi off then punching in through the iPad did not save the order, but kept the punched items in the checkout window. tapping on the home button while disconnected seemingly crashes Bluefy. a hard restart and reconnect shows the punched orders in checkout, not cleared cart, nor not in saved transactions.|

## What the results mean

* Test 1 or 2 works -> Target A (direct BLE) is possible. Claude Code will build and verify it.
* Only Test 3 works -> Target B: keep the JP58H, add one always-on Android device as print agent.
* Nothing works -> Target C: replace the printer with an iOS-friendly (BLE or Wi-Fi) 58 mm model before go-live.

