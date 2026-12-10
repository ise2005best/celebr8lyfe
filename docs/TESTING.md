# Testing the kiosk and table QR (M1)

This is the test list for the M1 demo screens. Each check has a box to tick once you've tried it yourself. Next to each one:

- **✅ Automated, passed 10 Dec**: Claude ran it on 10 Dec 2026 and it passed.
- **⬜ Not tested yet**: nobody has run it. It needs a person, real hardware, or a screen that isn't built yet.

Automated runs used a dev server on a Mac, system Chrome, and the sample Supabase project. Real phones, the kiosk touchscreen and iPads haven't been used yet.

## How to run the automated tests

| What | Command | Result on 10 Dec |
| --- | --- | --- |
| Money and Create Your Drink rules (unit) | `yarn test` | 17 passed |
| Database rules (SQL, on a scratch local Postgres built from the migrations and seed; never touches Supabase) | `yarn db:check` | 69 passed |
| Kiosk and table QR in a browser (Playwright) | `yarn e2e` | 37 passed |
| Report of the last browser run, with screenshots and traces of any failure | `yarn e2e:report` | |

Before you run them:

- **Dev server:** `yarn e2e` uses one already running on port 3001 (`yarn dev -p 3001`). If nothing is running, it starts one.
- **Other address:** to test elsewhere, set `E2E_BASE_URL`, for example `E2E_BASE_URL=https://preview-url yarn e2e`.
- **Browser screen sizes:**
  - kiosk: 1080 × 1920 (all tests) and 1440 × 2560 (home screen and a full order);
  - phone: 390 × 844 (all table tests) and 360 × 780 and 430 × 932 (layout tests).
- **Test data:**
  - The browser tests use **table 11** for the table story and **table 12** for layout.
  - Test guests are **Tester One (0800 000 0901)** and **Tester Two (0800 000 0902)**.
  - Table 11 is paid off and closed before and after the run.
  - Test guests are marked as sample data, and `supabase/demo-floor.sql` clears them with the rest.
- **Order numbers:** kiosk test orders use real order numbers for the day. Run `supabase/demo-floor.sql` on demo morning.
- **Staff side:** the waiter and bar screens aren't built yet, so the tests act as the waiter (confirm, POS payment) and the bar (start preparing) directly in the database.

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
- [ ] **T-01** Scanning opens the table's page with no sign-up: table number, Cocktail of the Month, Menu, Create Your Drink, Book the Lounge. ✅ Automated, passed 10 Dec
- [ ] **T-01** Each scan is recorded (a new `qr_scans` row). ✅ Automated, passed 10 Dec
- [ ] **T-01** Scanning a printed sticker with the phone camera opens the right table. ⬜ Not tested yet

### Menu and the first order

- [ ] The menu has sticky section tabs. Tapping one jumps there and turns it gold, and the tabs follow as you scroll. ✅ Automated, passed 10 Dec for tapping a tab. ⬜ Tabs following the scroll not tested yet
- [ ] Tapping an item opens a bottom sheet with a note for the bar ("Less ice"), and Add puts it in the order. ✅ Automated, passed 10 Dec
- [ ] The order sheet says a 10% service fee and 5% consumption tax are added to the bill. ✅ Automated, passed 10 Dec
- [ ] **T-02** The first Send asks for phone and name once, and offers the table's tab or your own. ✅ Automated, passed 10 Dec
- [ ] **T-02** A returning phone number fills in the name. ⬜ Not tested yet on the table QR (passes on the kiosk, and the SQL check "latest name replaces the old one" passes)
- [ ] **T-03** The table's first order waits for the waiter: "Your waiter will confirm it". ✅ Automated, passed 10 Dec
- [ ] Until the waiter confirms: Ready to pay, Order more and Send order are disabled, with a note saying why. ✅ Automated, passed 10 Dec
- [ ] The server also refuses a second order before confirmation. ✅ Automated, passed 10 Dec (the button is disabled; the server check is in the code, but no test calls it directly)

### Live bill

- [ ] **T-04** The floating bill button sits at the bottom right and says "Table's bill" (shared) or "Your bill" (own tab). ✅ Automated, passed 10 Dec
- [ ] **T-04** The bill shows each item with its status and who ordered it, then Subtotal, Service fee (10%), Consumption tax (5%) and Total. ✅ Automated, passed 10 Dec (amounts checked against `tableCharges`)
- [ ] **T-03/T-04** When the waiter confirms, the guest's bill changes to "Sent to the bar and kitchen" with no refresh. ✅ Automated, passed 10 Dec (whole step under 1 s on the dev server)
- [ ] Live updates arrive within 2 s on the deployed site (Vercel) over mobile data. ⬜ Not tested yet

### Changes, help and other guests

- [ ] **T-05** While the waiter hasn't confirmed the first order, you can remove your own item, after an "Are you sure" step, and the total drops. ✅ Automated, passed 10 Dec
- [ ] **T-05** Once an order is sent to the bar and kitchen, Remove is gone (ask the waiter instead), and the bar's progress (Preparing) shows live. ✅ Automated, passed 10 Dec
- [ ] **T-02** A second phone joins the same tab and sees everyone's items with names ("You" for their own). Their order skips confirmation. ✅ Automated, passed 10 Dec
- [ ] **T-06** Ask our team alerts the waiter and changes to "Help is coming". ✅ Automated, passed 10 Dec (alert row checked; there is no waiter screen yet)
- [ ] **T-02** Rescanning or reloading on the same phone returns to the same tab ("Hi Tester One"). ✅ Automated, passed 10 Dec

### Paying

- [ ] **T-07** Ready to pay offers "One person pays" or "Split equally". A split across 3 shows each amount, and the amounts add up to the balance. ✅ Automated, passed 10 Dec
- [ ] **T-07** Call waiter to pay raises a bill request alert that includes "3 payers". ✅ Automated, passed 10 Dec
- [ ] **T-08** After the POS payments, the guest sees "All paid" and a receipt with the POS references. ✅ Automated, passed 10 Dec
- [ ] **T-08** The receipt is still there after a reload. ⬜ Not tested yet in Playwright (checked with a script on 10 Dec, table 6)
- [ ] "Start a new order" after paying opens a fresh tab, and the next order goes through. ✅ Automated, passed 10 Dec (this test found a bug: sending within a second or two of tapping showed the join sheet again. Fixed on 10 Dec.)

### Start my own tab

- [ ] "Start my own tab instead" first explains that new orders go on your own bill and earlier items stay on the table's tab. "Stay on the table's tab" cancels. ✅ Automated, passed 10 Dec
- [ ] Confirming switches to "Your bill", and the table's earlier items are no longer shown to you (they stay on the table's tab). ✅ Automated, passed 10 Dec

### Layout on phones

- [ ] Home, menu and Create Your Drink fit 360, 390 and 430 px wide with no sideways scrolling, and every button is at least 40 px tall (44 px tap area). ✅ Automated, passed 10 Dec, all three widths
- [ ] On a real iPhone and a real Android phone: text size, safe areas (notch, home bar) and the keyboard covering inputs. ⬜ Not tested yet
- [ ] Readable in low light with the phone's brightness down. ⬜ Not tested yet

---

## 3. Money and drink rules (unit tests, `yarn test`)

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

## 4. Database rules (SQL checks, `yarn db:check`)

All ✅ Automated, passed 10 Dec. These run the real database functions on a scratch local copy of the database.

- [ ] **Guests:**
  - a returning phone keeps the same guest;
  - the latest name replaces the old one.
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
  - Ready raises an alert with the table and station;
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

## 5. Not built yet, so not tested

- [ ] **Waiter tablet `/waiter`:**
  - floor grid and alert tray;
  - confirm first orders;
  - POS payment entry;
  - void requests with manager PIN.

  Tested in the screens above only through the database.
- [ ] **Bar and kitchen screens `/station/[station]`:**
  - ticket cards;
  - amber and red timers;
  - one-tap Ready.
- [ ] **PWA:**
  - install;
  - offline cache;
  - actions queued while offline and resent on reconnect;
  - the "Reconnecting" banner after a drop;
  - waiter web push.
- [ ] **`/pay/[reference]`**, the page the kiosk QR opens on the guest's phone.
