# Testing the M1 screens

This is the test list for the M1 demo screens: kiosk, table QR, waiter tablet and stations. Staff PINs, table links, the sample menu and the demo floor are in [SAMPLE-DATA.md](SAMPLE-DATA.md). Each check has a box to tick once you've tried it yourself. Next to each one:

- **✅ Automated, passed 10 Dec**: Claude ran it on 10 Dec 2026 and it passed.
- **⬜ Not tested yet**: nobody has run it. It needs a person, real hardware, or a screen that isn't built yet.

Automated runs used a dev server on a Mac, system Chrome, and the sample Supabase project. Real phones, the kiosk touchscreen and iPads haven't been used yet.

## How to run the automated tests

| What | Command | Result on 17 Dec |
| --- | --- | --- |
| Money and Create Your Drink rules (unit) | `yarn test` | 21 passed |
| Database rules (SQL, on a scratch local Postgres built from the migrations and seed; never touches Supabase) | `yarn db:check` | 90 passed |
| Kiosk, table QR, waiter tablet and stations in a browser (Playwright) | `yarn e2e` | 60 passed in 3.6 min |
| Report of the last browser run, with screenshots and traces of any failure | `yarn e2e:report` | |

Before you run them:

- **Dev server:** `yarn e2e` uses one already running on port 3001 (`yarn dev -p 3001`). If nothing is running, it starts one.
- **Other address:** to test elsewhere, set `E2E_BASE_URL`, for example `E2E_BASE_URL=https://preview-url yarn e2e`.
- **Browser screen sizes:**
  - kiosk: 1080 × 1920 (all tests) and 1440 × 2560 (home screen and a full order);
  - phone: 390 × 844 (all table tests) and 360 × 780 and 430 × 932 (layout tests);
  - iPad Pro: 1194 × 834 (all staff tests), plus a layout check at 834 × 1194, 1366 × 1024 and 1024 × 1366.
- **Test data:**
  - The browser tests use **table 11** for the table story, **table 10** for joining with a name only, and **table 12** for layout.
  - `E2E_SHOTS=<folder> yarn e2e e2e/table-flow.spec.ts` saves a phone screenshot at each step of the table story, for checking against the Figma.
  - Test guests are **Tester One (0800 000 0901)** and **Tester Two (0800 000 0902)** on the guest screens, and **Tester Three (0800 000 0903)** in the staff tests.
  - Table 11 is paid off and closed before and after the run.
  - Test guests are marked as sample data, and `supabase/demo-floor.sql` clears them with the rest.
- **Order numbers:** kiosk test orders use real order numbers for the day. Run `supabase/demo-floor.sql` on demo morning.
- **Staff side:** the kiosk and table QR tests still act as the waiter (confirm, POS payment) and the bar (start preparing) directly in the database, so each story runs on its own. The staff tests in section 3 use the real waiter and station screens.

---

## 1. Kiosk (`/kiosk`)

Try these on the touchscreen itself, standing where a guest stands.

### Home and navigation

- [ ] **K-01** The home screen shows the Cocktail of the Month and four options (Order Now, Create Your Drink, Book an Experience, Store Services). There is no attract screen. ✅ Automated, passed 10 Dec, at 1080 × 1920 and 1440 × 2560
- [ ] **K-01** Order Now sits in the lower two-thirds of the screen and is at least 72 px tall. ✅ Automated, passed 10 Dec, both sizes
- [ ] **K-11** Book an Experience and Store Services show "Coming soon", and Back returns home. ✅ Automated, passed 10 Dec
- [ ] **K-10** VIP Membership shows the Classic, Gold and Black levels. ✅ Automated, passed 10 Dec
- [ ] **K-10** "Check your points" with a sample member's number shows their sample points. ⬜ Not tested yet
- [ ] In a landscape window (laptop), the home screen is two columns, the menu has 3–4 columns, and other screens are centred. ⬜ Not tested yet (checked by eye in screenshots on 9 Dec; no automated check)

### Ordering

- [ ] **K-02** The menu opens on Best sellers, and Add puts an item in the order with one tap. ✅ Automated, passed 10 Dec
- [ ] **K-03** Tapping a drink opens its page with ingredients and the story, and Add works from there. ✅ Automated, passed 10 Dec
- [ ] **K-09** Create Your Drink: base, flavours and extras, with the price adding up as you go (Vodka + Passion fruit + Lime + Fresh mint = ₦4,300). ✅ Automated, passed 10 Dec
- [ ] **K-09** Pairs that don't mix are blocked: after Lime, Cream is greyed out with "Doesn't go with Lime". ✅ Automated, passed 10 Dec
- [ ] **K-09** The glass changes with the base: whisky in a tumbler, tequila in a coupe, the others in a tall glass. Colours blend, and you can see ice and bubbles. ⬜ Not tested yet (checked by eye in screenshots on 10 Dec)
- [ ] The cart bar stays visible with the item count and total (₦52,300 for the test order). ✅ Automated, passed 10 Dec
- [ ] Start over empties the order and goes back home. ✅ Automated, passed 10 Dec

### Checkout and payment

- [ ] **K-04** Quick checkout: phone number on the keypad, then name, then "At the bar" or a table. ✅ Automated, passed 10 Dec
- [ ] **K-04** A returning phone number fills in the name ("Welcome back"). ✅ Automated, passed 10 Dec
- [ ] **K-05** The payment screen shows the service charge before you pay, the total, the QR code ("Pay on your phone") and the transfer account side by side, with the account's time left. ✅ Automated, passed 10 Dec
- [ ] **K-05** The service charge matches Paystack's fee formula (₦52,300 order → charge from `kioskServiceCharge`). ✅ Automated, passed 10 Dec (unit tests and browser)
- [ ] **K-06** After a card payment (simulated): order number, "with the bar", and a receipt that includes the service charge. ✅ Automated, passed 10 Dec
- [ ] **K-05** After a transfer payment (simulated) to Table 3, the order is paid and "we'll bring it to Table 3" is shown. ✅ Automated, passed 10 Dec
- [ ] **K-08** Pay at the bar: no service charge, "Pay ₦16,000 at the bar", and the receipt says "To pay at the bar". ✅ Automated, passed 10 Dec
- [ ] **K-05** Real Paystack test checkout: scan the QR with a phone and pay with a test card. ⬜ Not tested yet (Paystack test keys not set)
- [ ] **K-05** Real Paystack transfer account, paid from a test bank account. ⬜ Not tested yet (keys not set)
- [ ] The Paystack webhook signature check, with a real test event from Paystack. ⬜ Not tested yet (keys not set). Processing an event only once is tested in SQL, see section 4.

### Timers

- [ ] Leaving the kiosk idle shows "Still there?" after about 45 s and resets home at 60 s, emptying the order. ✅ Automated, passed 10 Dec (with a fast-forwarded clock)
- [ ] **K-07** The payment screen never resets on its own. After 5 minutes it asks "Still paying?". "Yes" keeps it, and Cancel order returns home. ✅ Automated, passed 10 Dec (with a fast-forwarded clock)
- [ ] Both timers in real time on the touchscreen. ⬜ Not tested yet

### On the kiosk hardware

- [ ] Everything is readable at arm's length in the lounge's lighting. ⬜ Not tested yet
- [ ] Every tap lands first time, including the keypad and the steppers. ⬜ Not tested yet
- [ ] It looks right on the 21.5" (1080 × 1920) and the 27" (1440 × 2560) screens. ⬜ Not tested yet on hardware (both sizes pass in the browser)

---

## 2. Table QR (`/t/[token]`)

Use your own phone. Scan a printed sample QR, or open `/t/sample-table-11` (any `sample-table-N` works).

### Opening the page

- [ ] **T-00** A made-up or retired code shows "This table code isn't active". ✅ Automated, passed 10 Dec
- [ ] **T-01** Scanning opens the table's page with no sign-up: table number, Cocktail of the Month, Menu, Create Your Drink, Book The Lounge, VIP Membership. ✅ Automated, passed 17 Dec
- [ ] **T-01** Each scan is recorded (a new `qr_scans` row). ✅ Automated, passed 10 Dec
- [ ] **T-01** Scanning a printed sticker with the phone camera opens the right table. ⬜ Not tested yet

### Menu and the first order

- [ ] The menu has sticky section tabs. Tapping one jumps there and turns it gold, and the tabs follow as you scroll. ✅ Automated, passed 10 Dec for tapping a tab. ⬜ Tabs following the scroll not tested yet
- [ ] Tapping an item opens a bottom sheet with a note for the bar ("Less ice"), and Add puts it in the order. On the menu, Add under a photo turns into − 1 +, and the gold order bar shows the count and total. ✅ Automated, passed 17 Dec
- [ ] The order sheet says a 10% service fee and 5% consumption tax are added to the bill. ✅ Automated, passed 10 Dec
- [ ] **T-02** The first Send asks for a name (phone number optional) once, and offers a Shared tab or an Individual tab, with neither chosen. Tapping Join too early says what's missing. ✅ Automated, passed 17 Dec
- [ ] **T-02** A guest can join with a name only; a half-typed number is still caught. ✅ Automated, passed 17 Dec (until migration `20261217000100` is on Supabase, the guest is asked to add a number instead, and the test checks that)
- [ ] **T-02** A returning phone number fills in the name. ⬜ Not tested yet on the table QR (passes on the kiosk, and the SQL check "latest name replaces the old one" passes)
- [ ] **T-03** The table's first order opens the "Waiting for confirmation" page, naming the table's waiter. ✅ Automated, passed 17 Dec
- [ ] **T-03** When the waiter confirms, the waiting page moves on to the menu with an "Order confirmed" toast (View bill). ✅ Automated, passed 17 Dec
- [ ] **T-03** When the waiter turns it down, "We couldn't take that order" shows their reason, and Edit order puts the items back in the cart. ✅ Automated, passed 17 Dec
- [ ] Until the waiter confirms: Pay now, Order more and Send order are disabled, with a note saying why. ✅ Automated, passed 17 Dec
- [ ] The server also refuses a second order before confirmation. ✅ Automated, passed 10 Dec (the button is disabled; the server check is in the code, but no test calls it directly)

### Live bill

- [ ] **T-04** The gold bill button sits at the bottom right with the amount ("₦34,500 • Bill"); the sheet is headed "Table's bill" (shared) or "Your bill" (own tab). ✅ Automated, passed 17 Dec
- [ ] **T-04** The bill shows each item with its status and who ordered it, then Subtotal, Service fee (10%), Consumption tax (5%) and Total. ✅ Automated, passed 10 Dec (amounts checked against `tableCharges`)
- [ ] **T-03/T-04** When the waiter confirms, the guest's bill changes to "Confirmed by waiter" with no refresh. ✅ Automated, passed 17 Dec
- [ ] Live updates arrive within 2 s on the deployed site (Vercel) over mobile data. ⬜ Not tested yet

### Changes, help and other guests

- [ ] **T-05** While the waiter hasn't confirmed the first order, you can remove your own item. Remove opens "Remove {item}?"; "Keep it" leaves it on the bill, "Remove it" takes it off (struck through, "Removed") and the total drops. ✅ Automated, passed 17 Dec
- [ ] **T-05** Once an order is sent to the bar and kitchen, Remove explains it can't be removed here ("This has gone to the bar") and offers Call waiter; the item stays. The bar's progress (Being prepared) shows live. ✅ Automated, passed 17 Dec
- [ ] **T-02** A second phone joins the same tab and sees everyone's items with names ("You" for their own). Their order skips confirmation. ✅ Automated, passed 10 Dec
- [ ] **T-06** Call waiter (in the header) asks first ("Chioma will come to table 11"), then alerts the waiter and changes to "Waiter is coming". ✅ Automated, passed 17 Dec
- [ ] **T-02** Rescanning or reloading on the same phone returns to the same tab ("Welcome back, Tester One"). ✅ Automated, passed 17 Dec

### Paying

- [ ] **T-07** Pay now offers "One person pays" or "Split equally". A split across 3 shows each amount, and the amounts add up to the balance. ✅ Automated, passed 10 Dec
- [ ] **T-07** Pay now stays locked, with "You can pay once everything you've ordered has been served.", until every item is served. ✅ Automated, passed 10 Dec
- [ ] **T-07** After the first of 3 payers pays, the guest sees Payer 2 and Payer 3 with what's left shared between them, the same as the waiter tablet. ✅ Automated, passed 10 Dec
- [ ] **T-07** Call waiter to pay raises a bill request alert that includes "3 payers". ✅ Automated, passed 10 Dec
- [ ] **T-08** After the POS payments, the guest sees "All paid" and a receipt with the POS references. ✅ Automated, passed 10 Dec
- [ ] **T-08** The receipt is still there after a reload. ⬜ Not tested yet in Playwright (checked with a script on 10 Dec, table 6)
- [ ] "Start a new order" after paying opens a fresh tab, and the next order goes through. ✅ Automated, passed 10 Dec (this test found a bug: sending within a second or two of tapping showed the join sheet again. Fixed on 10 Dec.)

### Start my own tab

- [ ] "Start my own tab instead" first explains that new orders go on your own bill and earlier items stay on the table's tab. "Stay on the table's tab" cancels. ✅ Automated, passed 10 Dec
- [ ] Confirming switches to "Your bill", and the table's earlier items are no longer shown to you (they stay on the table's tab). ✅ Automated, passed 10 Dec

### Layout on phones

- [ ] Home, menu and Create Your Drink fit 360, 390 and 430 px wide with no sideways scrolling, and every button's tap area is at least 40 px tall (the Figma's small buttons reach past their drawn edge). ✅ Automated, passed 17 Dec, all three widths
- [ ] On a real iPhone and a real Android phone: text size, safe areas (notch, home bar) and the keyboard covering inputs. ⬜ Not tested yet
- [ ] Readable in low light with the phone's brightness down. ⬜ Not tested yet

---

## 3. Waiter tablet (`/waiter`) and stations (`/station/bar`, `/station/kitchen`)

Use an iPad. Sample PINs (more in [SAMPLE-DATA.md](SAMPLE-DATA.md#staff-logins)):

| Name | Role | PIN |
| --- | --- | --- |
| Tobi | Waiter, tables 1–6 | 1111 |
| Chioma | Waiter, tables 7–12 | 2222 |
| Femi | Bar | 3333 |
| Bisi | Kitchen | 4444 |
| Kemi | Manager | 9999 |

The automated test plays one evening at table 12: a guest's phone, the waiter tablet, the bar and the kitchen, all open at once.

### Signing in

- [ ] Tap your name, then your 4-digit PIN. A wrong PIN says so and lets you try again. ✅ Automated, passed 10 Dec
- [ ] A waiter stays signed in for a 12-hour shift; the bar and kitchen screens stay signed in for 30 days. ⬜ Not tested yet
- [ ] Each screen keeps its own sign-in: signing in to the bar in another tab of the waiter's browser, then signing out of it, leaves the waiter signed in. ✅ Automated, passed 10 Dec

### Floor and alerts (waiter)

- [ ] **W-01** Tables by section, coloured by status: grey Free, green Open, amber Bill requested. Each open table shows its balance, guests, time open, and badges for Confirm order, Help and items ready. ✅ Automated, passed 10 Dec
- [ ] **W-01** "My tables" shows only your tables; "All tables" shows the whole floor. ✅ Automated, passed 10 Dec (My tables is the default for a waiter)
- [ ] **W-02a** After the first order is confirmed, a guest adding an item sends it straight to the bar, and the waiter gets "New order · Table 12: Tester Three added 1 × Heineken" and a New order badge on the tile. Got it clears it. ✅ Automated, passed 10 Dec
- [ ] **W-03/W-04** New alerts chime and stay in the tray until someone handles them; an unhandled alert chimes again every 30 s. ⬜ Not tested yet (sound needs a person listening)
- [ ] Alerts about a table that has since paid and closed disappear by themselves. ⬜ Not tested yet (seen on screen on 10 Dec)

### Orders (waiter)

- [ ] **W-02** A guest's first order shows as "Confirm first order · Table 12". Review order shows the items; Confirm and send passes it to the bar and kitchen, and the guest sees "Sent to the bar and kitchen". ✅ Automated, passed 10 Dec
- [ ] **W-02** Reject asks for a reason (out of stock, kitchen closing…), and the guest sees it. ⬜ Not tested yet
- [ ] **W-03** "Ready to serve · Table 12 drinks ready" appears when the bar marks Ready; Served clears it and the guest sees Served. ✅ Automated, passed 10 Dec
- [ ] **W-03** Served works from either place: Served on the alert, or Served on the item in the table panel ("Served · all ready" for several). Both mark the items served for the guest and clear the "Ready to serve" alert. Serving the drinks clears only the drinks alert; the food alert stays until the food is served. ✅ Automated, passed 10 Dec (one item from the panel; the per-station rule is in the SQL checks)
- [ ] **W-08** Once an order is sent, there's no Remove on the waiter tablet, even before the bar starts an item. Void sends it to the manager; after approval it leaves the bar screen and the guest sees Voided. ✅ Automated, passed 10 Dec
- [ ] **W-05** Add order: the waiter picks items (or builds a Create Your Drink) for a table; it goes straight to the bar and kitchen, marked "by waiter". ✅ Automated, passed 10 Dec (menu item; Create Your Drink not tested yet)
- [ ] **W-05** Open a free table and order for guests without phones. ⬜ Not tested yet

### Voids (waiter and manager)

- [ ] **W-08** Void asks for a reason; the item shows "Void pending" and stays on the bill. ✅ Automated, passed 10 Dec
- [ ] **W-08** "Void to approve" in the tray: Approve asks for the manager's PIN on the tablet. A waiter's PIN is refused; the manager's PIN removes the item, and the guest's bill drops. ✅ Automated, passed 10 Dec
- [ ] **W-08** Decline sends the waiter a "Void declined" note. ⬜ Not tested yet
- [ ] Signed in as the manager, Approve needs no PIN. ⬜ Not tested yet

### Payments (waiter and bar)

- [ ] **W-06** Take payment shows the amount large, offers the full balance or one share of a split, and needs the POS reference before Paid. The table turns Free at zero, and the guest sees All paid with the reference. ✅ Automated, passed 10 Dec (full balance)
- [ ] **W-06** Take payment stays locked, with "Serve everything on this bill before taking payment.", until every item on the tab is served. ✅ Automated, passed 10 Dec
- [ ] **W-06** Take payment turns gold once every item on the tab is served (or the guest has asked for the bill); before that it's the soft gold tint. ✅ Checked by Claude on screen 10 Dec (table 4, everything served: gold); not in the automated tests
- [ ] **W-06** A split paid one share at a time, each with its own POS reference. ⬜ Not tested yet on the tablet (passes in the table QR test through the database)
- [ ] **W-07** A pay-at-the-bar kiosk order shows "Pay at the bar" in the tray and "Unpaid · ₦14,000" on its bar ticket. Paid on POS (from the bar, or Mark paid on the tablet) clears both. ✅ Automated, passed 10 Dec (from the bar)
- [ ] Close table works only when every tab is paid. ⬜ Not tested yet

### Bar and kitchen

- [ ] **B-01** Drinks go to the bar and food to the kitchen; each screen shows only its own items. ✅ Automated, passed 10 Dec
- [ ] **B-02** Tickets show the order number, table or kiosk seat, guest name, items, Create Your Drink choices and notes. No recipes. ✅ Automated, passed 10 Dec for the items; options and notes seen on screen only
- [ ] Tickets are in order of arrival, with a timer that turns amber at 8 minutes and red at 15. ⬜ Not tested yet (checked by eye only)
- [ ] **B-03** Start shows "Preparing" to the guest; Ready removes the ticket and alerts the waiter. ✅ Automated, passed 10 Dec
- [ ] **B-03** A new ticket is marked New (gold outline) until Start; the chime plays when it arrives. ✅ Automated for the New mark, passed 10 Dec; the chime needs a listen on a real iPad
- [ ] **W-03a** Start on a table ticket shows "Being prepared · Table N" on the waiter tablet ("Bar started 1 × …"), and Ready clears it. ⬜ Browser check runs once migration `20261210000700` is on Supabase (skipped until then); ✅ SQL checks passed 10 Dec
- [ ] Staff screens opened already signed in show "Sound is off" until tapped once; the bar then goes away. ✅ Checked on screen 10 Dec
- [ ] **B-03** Kiosk orders collected at the bar move to "Ready for pickup", and Collected clears them. ✅ Automated, passed 10 Dec

### On the iPads

- [ ] The floor and alert tray fit 11" and 13" iPads in both orientations, with no sideways scrolling. ✅ Automated, passed 10 Dec
- [ ] Readable at arm's length in the lounge's lighting; every tap lands first time. ⬜ Not tested yet
- [ ] The kiosk, waiter, bar and kitchen screens each install as their own app (own name, opens on its own screen); the table QR has no install. ✅ Automated (manifests, names and icons), passed 13 Dec. ⬜ Not yet added to a real iPad's home screen
- [ ] With the connection off, the screen shows "No connection…"; a Start tapped then waits, and goes through once the connection is back. ✅ Automated, passed 13 Dec (also checked on a production build)
- [ ] A guest's phone opening `/kiosk`, `/waiter`, `/station/bar`, `/station/kitchen` or `/` sees "To order, scan the QR code on your table" and no PIN keypad; its table page still works. ✅ Automated, passed 13 Dec
- [ ] `/setup` refuses a wrong code and accepts the right one; the device then opens the staff screens. ✅ Automated, passed 13 Dec
- [ ] Service worker (production build): a signed-in bar screen reloaded offline shows its last state; a Start tapped offline, then a reload, goes through once back online; a page never visited shows the offline page. ✅ Checked with `scripts/check-service-worker.ts`, passed 13 Dec
- [ ] Web push: Turn on notifications on a Home Screen waiter app, then an alert arrives as a notification with the app closed. ⬜ Not tested yet (needs migration `20261213000100`, the deployed app and a real iPad)
- [ ] The kiosk fills a 13" iPad in portrait (1024 × 1366): home, menu (3 columns), item, Create Your Drink, cart, checkout and payment all fit. ✅ Checked on screen 13 Dec; the K-01 and K-02…K-07 layout tests also run at that size

---

## 4. Money and drink rules (unit tests, `yarn test`)

All ✅ Automated, passed 10 Dec.

- [ ] Naira formatting from kobo
- [ ] Kiosk service charge:
  - the lounge always receives the full order amount;
  - whole naira, and the smallest that does so;
  - ₦100 flat fee from ₦2,500;
  - capped at ₦2,000;
  - rejects bad amounts.
- [ ] Equal split: the remainder goes to the last payer, and the parts always add up.
- [ ] Table charges:
  - 10% service fee and 5% consumption tax on the subtotal;
  - zero for an empty bill;
  - rounded half up to the kobo, like the database;
  - uses the rates stored on the tab.
- [ ] Create Your Drink:
  - blocked pairs work both ways;
  - won't add a blocked option;
  - a new base replaces the old one;
  - exactly one base;
  - the price comes from the options.

---

## 5. Database rules (SQL checks, `yarn db:check`)

All ✅ Automated, passed 10 Dec. These run the real database functions on a scratch local copy of the database.

- [ ] **Guests:**
  - a returning phone keeps the same guest;
  - the latest name replaces the old one;
  - a guest can join with a name only, and guests without a phone are each their own guest (17 Dec).
- [ ] **QR:**
  - an unknown token is ignored;
  - the scan row records the tab.
- [ ] **Tabs:**
  - a second guest joins the same shared tab;
  - the table opens on its first tab;
  - a private tab is separate;
  - a guest not on a tab can't order on it;
  - a guest can remove their own item while the first order waits, but not once it's sent or being prepared.
- [ ] **Table orders:**
  - the first order waits for confirmation;
  - the waiter gets a confirm alert;
  - prices come from the menu;
  - lines split by station;
  - later orders go straight to the stations.
- [ ] **Create Your Drink on the server:**
  - blocked pairs are rejected, both ways;
  - a base is required;
  - a no-spirit drink can't take an extra shot;
  - priced from its options;
  - each option is recorded.
- [ ] **Stations:**
  - the kitchen can't change bar lines;
  - Start tells the table's waiter what was started, once (a second Start adds no alert);
  - Ready raises an alert with the table and station, and clears the being-prepared alert;
  - kiosk orders raise neither when collected at the bar;
  - an order completes when every line is served.
- [ ] **Voids:**
  - a waiter can't approve one;
  - the item stays on the bill until approved;
  - approval removes it;
  - every approval is audited.
- [ ] **Table money:**
  - 10% fee and 5% tax on the subtotal, rounded half up;
  - the total and balance include them;
  - voided lines are excluded;
  - split amounts add up.
- [ ] **Closing a table:**
  - a tab can't be overpaid;
  - a POS reference is required;
  - a tab stays open until zero and closes at zero;
  - the table stays busy while a private tab owes, and frees when every tab is at zero.
- [ ] **Kiosk payments:**
  - the order waits for payment;
  - a wrong amount doesn't release it;
  - the right amount marks it paid;
  - **a repeated webhook is processed once**;
  - a second confirmation is a no-op;
  - a late payment is accepted and releases a cancelled order.
- [ ] **Pay at the bar:**
  - closes the Paystack payment;
  - goes to the bar with an Unpaid alert;
  - must be the full amount, with no service charge;
  - the alert clears once paid.
- [ ] **Other:**
  - order numbers are unique per day;
  - staff PIN check (right and wrong);
  - realtime pings for the bar station and the tab.

---

## 6. Not built yet, so not tested

- [ ] **`/pay/[reference]`**, the page the kiosk QR opens on the guest's phone.
