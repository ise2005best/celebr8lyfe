# Sample data and logins (M1)

Everything you need to run, test or demo M1: where each screen lives, the staff PINs, and what the sample menu, tables, guests and demo floor contain.

**All of it is fake.** Every row has `is_sample = true` and is deleted before the 31 Dec launch. The sample PINs below must not survive into launch: real staff get their own names and PINs.

Sources: `supabase/seed.sql` (people, tables, menu) and `supabase/demo-floor.sql` (live activity). If this page and those files disagree, the files are right; please fix this page.

## Screens

| Screen | Path | Who signs in |
| --- | --- | --- |
| Kiosk | `/kiosk` | Nobody. Guests enter a name and phone number at checkout |
| Table QR | `/t/sample-table-01` … `/t/sample-table-12` | Nobody. Guests enter a name and phone number when they first order |
| Waiter tablet | `/waiter` | Waiters and the manager |
| Bar screen | `/station/bar` | Bar staff and the manager |
| Kitchen screen | `/station/kitchen` | Kitchen staff and the manager |
| Manager dashboard | `/dashboard` | Not built yet (M2) |

Locally the app runs at `http://localhost:3000` (`yarn dev`).

### Setting up a lounge device

The kiosk and the staff screens open only on the lounge's own devices. Anywhere else, such as a guest's phone, `/kiosk`, `/waiter` and `/station/...` show "To order, scan the QR code on your table", with no PIN keypad. Set up each kiosk, iPad and laptop once:

1. Open `/setup`.
2. Type the setup code: `DEVICE_SETUP_CODE` in `.env.local` (and in Vercel's environment variables once deployed). Change it before launch.
3. The device now lists the screens. It stays set up for about a year, unless its browser data is cleared.

An installed Home Screen app on iPad keeps its own cookies, so open `/setup` inside the installed app if it shows the "scan the QR code" page. The simplest order is: set up in Safari, add the screen to the Home Screen, open it, and set it up there too if asked.

### Installing a screen as an app

The kiosk, the waiter tablet and each station install as their own app, named Kiosk, Waiter, Bar and Kitchen. Each opens straight on its own screen, full screen, with no browser bar. The table QR isn't installed: guests just scan.

- **iPad (Safari):** open the screen, for example `/waiter`, tap Share, then **Add to Home Screen**.
- **Chrome or Edge (kiosk PC, laptop):** open the screen, then **Install** in the address bar.
- The icon is a placeholder "C8" mark until the lounge sends its logo. Run `node scripts/make-icons.mjs` (with the dev server on port 3001) to redraw it.

If the Wi-Fi drops, the screen shows "No connection. What you tap now will send as soon as it's back." Taps made then (Start, Ready, Served, Confirm and so on) go through by themselves when the connection returns, even if the screen was reloaded meanwhile. A reloaded screen shows what it last had. Kiosk taps wait only while the kiosk screen stays open. (The offline copy and held taps across a reload need the deployed or `yarn build && yarn start` app; `yarn dev` has no service worker.)

Live updates between screens need the internet: while it's down, each screen keeps what it last had, and they all catch up within seconds of the connection returning.

### Notifications on the waiter iPads

Alerts can also arrive as notifications, even when the Waiter app is closed or the iPad is locked:

1. The app must be deployed (HTTPS) and added to the Home Screen; iPads only allow notifications for Home Screen apps.
2. Open the Waiter app, sign in, and tap **Turn on notifications**, then Allow.
3. Notifications go to the table's own waiter (all waiters and the manager for an alert with no waiter). Signing out stops them on that iPad until someone signs in again.


## Staff logins

On a staff screen, tap your name, then type your PIN.

| Name | Role | PIN | Can sign in to | Tables |
| --- | --- | --- | --- | --- |
| Tobi | Waiter | 1111 | Waiter tablet | 1–6 (Lounge) |
| Chioma | Waiter | 2222 | Waiter tablet | 7–12 (Rooftop, VIP) |
| Femi | Bar | 3333 | Bar screen | |
| Bisi | Kitchen | 4444 | Kitchen screen | |
| Kemi | Manager | 9999 | Every staff screen | All |

- **Manager approvals:** voids need a manager. A waiter taps Approve, then Kemi types 9999 on the waiter's tablet. Signed in as Kemi, Approve needs no PIN.
- **How long a sign-in lasts:**
  - waiters and the manager: 12 hours;
  - bar and kitchen screens: 30 days, because they stay on one device.
- **Sign out:** use the button in the screen's header.
- **One sign-in per screen:** the waiter tablet, bar screen and kitchen screen each keep their own sign-in. On one laptop you can have all three open in tabs; signing in or out on one doesn't touch the others.
- **Guests:** a guest's session on their phone lasts 16 hours.

## Tables

12 tables, each with a fixed sample QR token, so printed demo QR codes keep working after a reseed.

| Tables | Section | Waiter | QR link |
| --- | --- | --- | --- |
| 1–6 | Lounge | Tobi | `/t/sample-table-01` … `/t/sample-table-06` |
| 7–9 | Rooftop | Chioma | `/t/sample-table-07` … `/t/sample-table-09` |
| 10–12 | VIP | Chioma | `/t/sample-table-10` … `/t/sample-table-12` |

Real stickers will use random tokens that never contain the table number. The `sample-table-NN` pattern is for the demo only.

The automated browser tests use two of these tables:

- table 11 for the table QR story;
- table 12 for the staff screens and layout checks.

Avoid them while tests are running.

## Menu

Prices are per serving, in naira. Food goes to the kitchen; everything else goes to the bar.

| Section | Station | Items |
| --- | --- | --- |
| Signature Cocktails | Bar | Guinness Martini 16,000 · Lagos Waters 14,000 · Smoky Sunset 15,000 · Green Confetti 14,000 · Mango Margarita 15,000 |
| Classic Cocktails | Bar | Gin & Tonic 11,000 · Aged Old Fashioned 18,000 · Martini 13,000 · Whisky Sour 13,000 |
| Mocktails | Bar | Mint Lemonade 7,000 · Orange & Peach Iced Tea 7,000 · Fruit Punch 7,500 · Zobo Spritz 6,500 |
| Fresh Juices | Bar | Fresh Pineapple Juice 5,000 · Fresh Watermelon Juice 5,000 · Tiger Nut Drink 5,500 |
| Straight Servings (50 ml) | Bar | Singleton 15 22,000 · Singleton 18 35,000 · Lagavulin 12 30,000 · Oban 14 28,000 · Talisker 10 26,000 · Johnnie Walker Gold Label 30,000 · Johnnie Walker Blue Label 75,000 · Don Julio 1942 65,000 |
| Beer & Stout | Bar | Guinness Foreign Extra 4,000 · Star Lager 3,500 · Heineken 4,000 |
| Small Chops | Kitchen | Small Chops Platter 12,000 · Beef Suya 9,500 · Peppered Gizzard 8,000 |
| Grills | Kitchen | Grilled Chicken Wings 12,000 · Asun 11,000 · Grilled Croaker 22,000 |
| Mains | Kitchen | Smoky Party Jollof & Chicken 14,000 · Fried Rice & Turkey 15,000 · Gizdodo 10,000 |

- **Best sellers, in order:**
  1. Guinness Martini
  2. Lagos Waters
  3. Aged Old Fashioned
  4. Smoky Sunset
  5. Mango Margarita
  6. Beef Suya
- **Staff picks:** Guinness Martini, Aged Old Fashioned, Zobo Spritz, Small Chops Platter.
- **Photos:**
  - Most drinks use photos from the lounge's own site, reused as sample content only.
  - Items without a photo (Fruit Punch, Zobo Spritz, Tiger Nut Drink, Star Lager, Heineken and all the food) show a placeholder.

### Cocktail of the Month

| Months | Drink | Headline |
| --- | --- | --- |
| December 2026 | Guinness Martini | "Dark, creamy and ice cold: stout meets Black Label and cold brew." |
| January 2027 | Smoky Sunset | "Smoke, blood orange and a slow warm finish." |

The kiosk picks the drink by today's date in Lagos, so January's drink appears on 1 Jan without anyone changing it.

### Create Your Drink

A custom drink costs the sum of the options chosen. It always goes to the bar, and the bar sees the options, never a recipe.

| Step | Options (₦) |
| --- | --- |
| Base (pick one) | Vodka 3,000 · Gin 3,000 · White Rum 3,000 · Tequila 4,000 · Bourbon 4,500 · No spirit 0 |
| Flavours | Passion fruit 500 · Lime 500 · Mango 500 · Pineapple 500 · Watermelon 500 · Hibiscus 600 · Ginger 500 · Cream 800 · Coffee 700 |
| Add-ons | Extra shot 1,500 · Soda top 500 · Fresh mint 300 · Chilli rim 300 · Honey 400 · Gold shimmer 2,000 |

Some pairs can't be chosen together. The screen greys them out, and the server checks again when the order is sent:

- Cream with Lime, Pineapple or Passion fruit (citrus curdles cream);
- Watermelon with Coffee;
- No spirit with Extra shot.

The picture of the drink is a 2D glass that depends on the base:

| Base | Glass |
| --- | --- |
| Bourbon | Short tumbler |
| Tequila | Coupe |
| Vodka, Gin, White Rum, No spirit | Tall glass |

Example: Tequila + Mango + Chilli rim = ₦4,800, in a coupe.

## Sample guests and members

A guest's identity is their phone number. A returning number with a new name replaces the old name.

| Name | Phone | Member |
| --- | --- | --- |
| Ada | +234 800 000 0101 | Gold, 2,450 points |
| Tunde | +234 800 000 0102 | Black, 9,800 points |
| Zainab | +234 800 000 0103 | Classic, 320 points |
| Kelechi | +234 800 000 0104 | Not a member |
| Seyi | +234 800 000 0105 | Not a member |
| Ifeoma | +234 800 000 0106 | Gold, 3,100 points |

Membership is dummy data for the demo. From launch it shows "Coming soon" with no points, until M3.

**Test guests** are made by the automated tests. They're marked as sample data, and `demo-floor.sql` clears their activity.

| Name | Phone | Used by |
| --- | --- | --- |
| Tester One | 0800 000 0901 | Kiosk and table QR tests |
| Tester Two | 0800 000 0902 | Table QR tests (second guest at the table) |
| Tester Three | 0800 000 0903 | Waiter and station tests |

For trying screens by hand, any made-up number in the same `0800 000 09xx` range works.

## Demo floor

`supabase/demo-floor.sql` wipes all live activity:

- orders, tabs, payments, alerts and voids;
- QR scans and audit entries;
- today's order numbers.

It then stages a busy evening. Run it on demo morning so the timers look fresh. It refuses to run once real menu content is loaded.

| Where | Waiter | What's happening | Bill so far (₦) |
| --- | --- | --- | --- |
| Table 3 | Tobi | Ada and Tunde share a tab. 2 Lagos Waters being made at the bar. A Beef Suya is waiting in the kitchen ("Extra yaji, onions on the side"). A Guinness has been served. Tunde added his own drink (Tequila, Mango, Chilli rim) 6 minutes ago. | 46,300 + 4,630 service + 2,315 tax = **53,245** |
| Table 5 | Tobi | Kelechi's first order is waiting for the waiter to confirm: Mango Margarita and Grilled Chicken Wings. | 27,000 + 2,700 + 1,350 = **31,050** |
| Table 8 | Chioma | Zainab and Seyi have everything served. They've asked for the bill, split 2 ways. | 54,500 + 5,450 + 2,725 = **62,675** (31,337.50 each) |
| Table 10 (VIP) | Chioma | Ifeoma has a private tab. Singleton 18 is ready to take over ("Neat, water on the side"), Asun is cooking, and she's asked for help. | 46,000 + 4,600 + 2,300 = **52,900** |
| Kiosk | — | Zainab paid by card for 2 Guinness Martinis, now ready for pickup at the bar. | 32,000 + 589 service charge = **32,589**, paid |
| Kiosk | — | Tunde chose pay at the bar for 2 Guinness, so the bar sees them marked **Unpaid**. | 8,000, unpaid |
| Kiosk | — | Seyi paid by transfer for Smoky Party Jollof & Chicken plus a Fresh Pineapple Juice, to be taken to table 2. | 19,000 + 391 = **19,391**, paid |

What each screen shows after the reset:

| Screen | Shows |
| --- | --- |
| Tobi's waiter tablet | Table 5's order to confirm |
| Chioma's waiter tablet | Table 8's bill request and table 10's help call |
| Bar | Table 3's drinks, table 10's ready whisky, Zainab's pickup and Tunde's unpaid beers |
| Kitchen | Table 3's suya, table 10's Asun and Seyi's jollof |

## Triggering alerts

Alerts appear in the tray on the left of the waiter tablet. They chime when they arrive, chime again every 30 seconds while any are open, and stay until someone acts on them.

**Before you start:**
- Alerts go to the table's own waiter: Tobi for tables 1–6, Chioma for 7–12. Signed in as the other waiter, tap **All tables** to see them.
- The chime only plays after someone has touched the screen once (signing in counts). That's a browser rule. A staff screen that opens already signed in shows a gold **Sound is off** bar at the top: tap it once.
- The bar and kitchen screens chime too, when a new ticket arrives. New tickets are marked **New** with a gold outline until someone taps Start or Ready.

The easiest setup is two windows side by side: a phone-sized one on `/t/sample-table-05` (or any table) and the waiter tablet on `/waiter`.

| Alert | How to trigger it | What clears it |
| --- | --- | --- |
| **Confirm first order** | On a free table's QR page, add items and send the first order. | **Review order**, then Confirm and send (or Reject with a reason) |
| **New order** | Once a table's first order is confirmed, add more items from the guest's phone and send them. They go straight to the bar and kitchen, and the alert says who added what ("Table 5: Kelechi added 1 × Heineken"). | **Got it**, or it goes by itself once that order is served |
| **Ready to serve** | Once a table order is confirmed, tap **Ready** on its ticket on `/station/bar` or `/station/kitchen`. Kiosk orders for a table also raise it; kiosk drinks collected at the bar don't. Drinks and food get separate alerts. | **Served** on the alert, or **Served** on the item in the table panel. Either marks the items served for the guest and clears the alert |
| **Being prepared** | Once a table order is confirmed, tap **Start** on its ticket on `/station/bar` or `/station/kitchen`. The alert says what was started ("Bar started 1 × Guinness Martini"). It chimes once, with no 30-second reminder. Kiosk orders don't raise it. | **Got it**, or it goes by itself at **Ready** (the Ready to serve alert takes over) |
| **Help needed** | On the table QR, tap **Call table waiter** (home screen or bill). The guest's button then reads "Waiter is on the way" until the alert is cleared. | **On my way** |
| **Bill requested** | On the table QR, open the bill, tap **Ready to pay**, pick one payer or a split, then **Call waiter to pay**. The guest can't do this until the first order is confirmed. | **Take payment**, then record each POS payment. It clears once the tab is paid in full. |
| **Pay at the bar** | On `/kiosk`, at checkout tap **Pay at the bar** (beside Continue to payment), or **Pay at the bar instead** on the payment screen. | **Mark paid**, here or with Paid on POS on the bar screen |
| **Void to approve** | On the waiter tablet, open a table and tap **Void** on any item already sent to the bar or kitchen, started or not. There's no plain Remove once an order is sent. Pick a reason, then **Send to manager**. | **Approve** (Kemi's PIN, 9999) or **Decline** |
| **Void declined** | Decline a void. The waiter who asked for it is told. | **OK** |

For a tray that's already full, run `supabase/demo-floor.sql`:

| Waiter | Alerts waiting |
| --- | --- |
| Tobi | Table 5's first order, and Tunde's added drink at table 3 |
| Chioma | Table 8's bill request, table 10's help call, table 10's ready whisky |
| Everyone | Tunde's pay-at-the-bar kiosk order |

## Money on the sample bills

- **Table bills** (table QR and waiter orders) add two charges, each on the subtotal and rounded half up to the kobo:
  - a 10% service fee;
  - a 5% Lagos consumption tax.

  The rates are copied onto each tab when it opens.
- **Kiosk orders** add only a service charge that covers Paystack's fee, so the lounge receives the full order amount:
  - Paystack's fee is 1.5% plus ₦100, with the ₦100 waived under ₦2,500 and the fee capped at ₦2,000;
  - the charge is the smallest whole-naira amount that covers that fee.

  | Order | Service charge |
  | --- | --- |
  | ₦2,000 | ₦31 |
  | ₦5,000 | ₦178 |
  | ₦19,000 | ₦391 |
  | ₦32,000 | ₦589 |
  | ₦150,000 or more | ₦2,000 |

- **Pay at the bar** and table payments have no Paystack service charge.
- **Table bills and pay-at-the-bar orders:** staff key the amount into the lounge's POS, then tap Paid and enter the POS reference.

## Payments in the demo

Paystack stays in test mode for M1.

- **Without Paystack keys** (the current setup), the kiosk uses a simulator:
  - the payment screen shows **Simulate card payment** and **Simulate transfer** buttons;
  - the transfer details show "Test Bank (simulated)".
- **The QR on the payment screen can't be used yet.** It points to `/pay/<reference>`, a page that isn't built, so scanning it gives "page not found". Use the simulator buttons instead.
- **Once test keys are set** (`PAYSTACK_SECRET_KEY`), the real Paystack test checkout and transfer accounts are used and the simulator turns off. To keep it on anyway, set `PAYMENT_SIMULATOR=on`.

## Resetting and cleaning up

| When | What to run (Supabase SQL editor) |
| --- | --- |
| Empty database, after the migrations | `supabase/seed.sql` (once) |
| Before a demo or a test session | `supabase/demo-floor.sql` |
| Before launch (by Mon 28 Dec) | Delete every row with `is_sample = true`, then load the lounge's real menu, prices, photos, Cocktail of the Month, Create Your Drink options and staff. The delete script isn't written yet; `seed.sql` mentions a `supabase/delete-sample-rows.sql` that doesn't exist. |

After launch, an item with missing content is hidden, never shown as a sample.
