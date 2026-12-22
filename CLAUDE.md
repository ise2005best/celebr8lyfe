@AGENTS.md
@docs/AGENTS.md

# Decisions made after the PRD

These were agreed on 8 Dec 2026. Where they differ from `docs/PRD.md` or `docs/AGENTS.md`, this section wins.

## Scope for the contract (19 Dec)

- The PRD is **frozen** as of 19 Dec. Don't add or widen features beyond it; anything new is a change request (agreement clause 6.2), recorded in the PRD's Decisions log once approved.
- In scope: M1 and M2 (inventory, reservations and real membership points), both ready Tue 22 Dec; staff training 23 Dec, and 24 Dec if needed. M3, the manager dashboard, goes live Thu 14 Jan 2027, two weeks after launch; that day is Completion. Then 4 months of maintenance, with handover (source code and accounts) during the first month. Until M3, our team adds staff (including the reservation manager) and sets membership rules.
- The admin (manager role) adds and removes staff and their PINs, assigns tables and sees a live floor view and table QR stats in the dashboard (M3). There is no QR reissue, in the dashboard or on request.
- Inventory: stock is counted by ingredient. Each drink, dish and Create Your Drink choice has a recipe (ingredients and measures); an item sold whole is its own ingredient. Waiters add and view stock and set each ingredient's low-stock level; reaching it alerts the bar and kitchen screens. An item whose ingredients can't cover one more shows as sold out and can't be ordered. Recipes never appear on station screens (PRD I-01…I-04, D-12).
- Reservations: a screen only for a new reservation-manager role. A booking has a time and a table; the table shows as Reserved to all other staff from the moment it's booked, and is released 1 hour after the booked time if nobody arrives. Its table QR says it's reserved and takes no orders until the guests are marked seated (PRD R-01…R-06).
- Book an Experience is in M3, once its details are agreed (D-10). Dropped: WhatsApp messages of any kind, printing, detailed sales reports, Store Services and QR reissue. Ignore these where older text still mentions them.

## Data in M1

- M1 runs on the planned Supabase database, filled from `supabase/seed.sql` with dummy rows (`is_sample = true`). Don't use local mock fixtures or hard-coded arrays in components; screens read the same tables they will use at launch.
- The menu is real from 17 Dec: `supabase/menu.sql` loads the lounge's No. 8 Reserve menu (124 items, `is_sample = false`) and deletes the sample menu. Run it after `seed.sql` and before `demo-floor.sql`; re-running rebuilds the menu, and it refuses once real staff exist. Prices printed in thousands are converted (20 → ₦20,000). Cigars and shisha go to the bar. Best sellers (Negroni, Jungle Bird, Old Fashioned, Paloma, Margarita, Beef Suya) and the Cocktail of the Month (Margarita) are placeholders until the owner chooses; the tests rely on them. Photos come from the lounge's site where one matches; the rest are placeholders until Cloudinary photos are added.
- Paystack stays in test mode.

## Money on table bills (agreed 10 Dec)

- Table bills (table QR and waiter tabs) add a **10% service fee** and **5% Lagos consumption tax**, both on the subtotal, rounded half up to the kobo. Bill breakdown: Subtotal, Service fee, Consumption tax, Total.
- The rates are copied onto each tab when it opens (`tabs.service_fee_bps`, `tabs.consumption_tax_bps`), so later changes never alter an open or past bill. `tab_total` includes them, so splits, the POS payment cap and closing a table do too.
- Kiosk orders don't get these. They keep only the Paystack-fee service charge.

## Table ordering rules (agreed 10 Dec)

- Until the waiter confirms a table's first order, nobody at the table can send more orders or pay, whichever tab they are on. Enforced in `place_order` and `guest_request_bill` with the table row locked, not just on screen (migration `20261210000600`).
- A table bill is paid only once everything on it has been served: the guest's Ready to pay and the waiter's Take payment stay locked until then, and the database refuses a bill request or POS payment while any item is sent, preparing or ready (`items_not_served`).
- A split bill shows the same shares on the guest's phone and the waiter tablet: what's left, shared among the payers who haven't paid yet (`remainingShares` in `lib/money.ts`). Staff see a split as what to collect, not a list of amounts (user, 22 Dec): "collect ₦11,500 from each of 3 payers", or "₦11,500.02 from Bill 1, ₦11,500 from each of the other 2" when Bill 1 carries the leftover kobo (`describeSplit`; the alert's wording comes from migration `20261222000200`).
- Each payment on a bill has its own POS slip (user, 22 Dec): a POS reference already used on that bill is refused, ignoring spaces and letter case. Take payment says so and keeps Paid locked, and the database refuses it too (`duplicate_pos_reference`, migration `20261222000300`). Different bills may share a number, since terminals and days repeat them.
- A shared tab is labelled "Table's bill"; a private tab is "Your bill".
- "Start my own tab instead" asks for confirmation first: new orders go on the guest's own bill, and what's already ordered stays on the table's tab.
- A guest can remove their own item only while the table's first order is waiting for the waiter. Once an order has gone to the bar or kitchen, only staff can take an item off (a void). This replaces "until the station marks it preparing" (`guest_remove_line`, migration `20261210000200`). Since 17 Dec (Figma) the guest's Remove stays visible on their own items and, once sent, opens a sheet explaining why it can't be removed, with Call waiter.
- Staff follow the same line: once an order has gone to the bar or kitchen, taking any item off is a manager-approved void, even if the station hasn't started it. The waiter tablet has no plain Remove (`staff_remove_line`, migration `20261210000300`).
- Waiter alerts chime when they arrive and again every 30 seconds while any are unhandled. Each tablet can turn the 30-second reminders off (the tray's Reminders on/off, kept on that tablet); new alerts still chime once (user, 22 Dec).
- When the bar or kitchen taps Start on a table's ticket, the table's waiter gets a "Being prepared" alert naming what was started. It chimes once, without the 30-second reminder, and clears itself at Ready (or Served), or with Got it. Kiosk orders raise none (migration `20261210000700`).
- New tickets on the bar and kitchen screens chime (three rising notes) and are marked **New** with a gold outline until someone taps Start or Ready.
- Browsers block sound until the screen is tapped. Staff screens that open already signed in show a gold "Sound is off" bar until someone taps it.
- Each staff screen (waiter, bar, kitchen) keeps its own sign-in cookie, so signing in or out on one never affects another in the same browser.

## Busy night (code review, 22 Dec)

Agreed with the user after reviewing M1 for a full night: 15 tables and 50–60 guests. Migration `20261222000400`.

- **Alert order:** the tray lists what needs the waiter by importance, then oldest first: Bill requested, Calling you, Confirm first order, voids to approve, New order, Ready to serve, Pay at the bar, void requests, then Being prepared under Earlier.
- **Stale alerts are cleared by the database:** an order's New order and Being prepared alerts when it completes or is cancelled, a closed tab's alerts, and every alert on a table once it frees. The tray reads up to 200 open alerts.
- **Splits count from the split:** `tabs.split_payments_before` records how many payments the bill had when the guests chose to split. Bill N and the shares count only payments since then; the bill page notes what was paid before.
- **Live updates:**
  - Screens refetch on a ping. They poll every `pollMs` only while the live connection is down, plus a slow safety poll while it's up (60 s by default; 2 min for stock). The kiosk payment page keeps its 5 s check.
  - Stock changes ping their own `stock` topic, which only the waiter tablet hears. Before the migration they ping `menu`.
  - The waiter tablet fetches stock itself (`loadStock`) on open, on a ping and after its own edits, not on every refresh.
- **Menu cache:** `getMenu` is cached on the server for up to 4 s (`'use cache'`, tag `menu`). A `menu` ping refreshes again 4.5 s later, so menu changes still show within 5 s.
- **Taps:**
  - Each bar or kitchen ticket locks on its own while its tap is in flight, or held offline (`useRun().runFor`).
  - A tap that throws shows "That didn't go through" instead of breaking the screen.
  - Each screen has an `error.tsx` with Try again.

## Table QR redesign from the Figma (17 Dec)

- The table QR guest screens follow the Figma file `96LTxU21fpcHUQ1bzdlF9Z` ("Souljier — Homepage Redesign") pixel for pixel at phone width (402 px frames) and tablet width (834 px frames, from 768 px up, the `tab:` variant in `globals.css`). Its desktop (1728) frames aren't built and aren't wanted for now (17 Dec). Where the Figma and the older design rules below disagree, the Figma wins on the table QR. The kiosk and staff screens keep their own design.
- Sizes are the Figma's own px values. Text is trimmed to cap height and baseline (`trim` utility), as Figma measures it; one-line text that may be cut uses `truncate-trim`, not `truncate`. Building blocks are in `app/t/[token]/_components/ui.tsx`.
- Type on the table QR: Plus Jakarta Sans (`font-jakarta`) for text, Inter (`font-inter`) for some labels, and the display serif (`font-display`) for page titles. The Figma's serif is Editor's Note, a paid font; Instrument Serif stands in until the licensed files are added. Figures are the font's plain ones, not tabular.
- The Figma draws small buttons (16–30 px tall). Their tap area reaches past the drawn edge with an invisible `::after`, to at least 40 px.
- Gold is `#c8a94d` (from the Figma) everywhere.
- Logo (17 Dec): the No. 8 Reserve badge replaces the Celebr8Lyfe text wordmark on every screen (`public/brand/no8-reserve.svg`, shown by `components/ui/wordmark.tsx`). The client's only copy was a 302 × 167 JPEG, so the SVG is traced from it (shape plus tone layers); swap in the designer's original vector when it arrives. On the table QR it sits left in the header with the table number beside it; the header heights are unchanged. Screens name the lounge No. 8 Reserve (17 Dec): the welcome headings ("Welcome to No. 8 Reserve"), page titles, installed app names, the kiosk VIP heading, the offline page and push notifications. Celebr8Lyfe remains the project and code name.
- Header on every table page: logo (home), table number, Call waiter (asks first: "{Waiter} will come to table N"). The bill button is a gold pill bottom right ("₦X • Bill").
- The table's first order opens a "Waiting for confirmation" page. Confirmed: an "Order confirmed" toast with View bill. Turned down: "We couldn't take that order" with the waiter's reason, Edit order (puts it back in the cart) and Call waiter.
- The bill says "Confirmed by waiter" for an order a waiter confirmed (`orders.confirmed_at`), "Sent to the bar/kitchen" for later orders, then "Being prepared", "Ready", "Served". Its main button is "Pay now".
- Joining offers "Shared tab" or "Individual tab", with neither chosen; Join shows what's missing if tapped too early.

## New Figma screens (20 Dec)

- Table QR, from the Figma:
  - "Pay now" opens a **Summary** page: the items, the breakdown, then (shared tab) "One person pays it all" or "Split equally" with a payer count. Shares are labelled **Bill 1, Bill 2…**, never by name, and the leftover kobo goes to **Bill 1**, the guest who asked to split (`splitEqually`, `remainingShares`, SQL `split_amounts`, migration `20261220000100`). The button reads "Call waiter to pay". A private tab says "Only your own items are on this bill."
  - Once the bill is requested, the bill sheet says "{Waiter} is bringing the POS" / "Pay by card or transfer when they arrive", with each Bill N still to pay.
  - Fully paid: the receipt is a full page ("Thank you, {name}"), opened by itself when the last payment lands and by the Receipt pill after. It has no printing line.
  - Call waiter shows a green toast: "{Waiter} has been called" / "They're on their way to Table N."
  - A code that matches no table shows "This QR code no longer works", with the logo only in the header.
  - Create Your Drink is the Figma's page (`builder.tsx`): glass, price, Base / Flavours / Extras steps, two-column options.
  - Book The Lounge and VIP Membership show a Coming soon badge on the home rows and a Coming soon page. They stay tappable.
- Waiter tablet:
  - Sign-in (shared with the bar and kitchen) follows the Figma: "Who's serving?", "Select your name and enter your PIN", name chips, PIN boxes, a keypad with Clear and Delete, and Sign in. A wrong PIN reads "Invalid PIN. Try again." It still signs in by itself at the fourth digit.
  - The header shows who's serving under the logo.
  - Pages: Tables, Stock and Unpaid Kiosk. There are no Alerts or Orders pages: alerts keep their tray beside every page, and orders are reached from alerts and the table panel.
  - Landscape keeps the floor and the alert tray side by side, with the pages as tabs in the header, for the biggest tap area (the user asked for this). Portrait has a narrow rail on the left, alerts on top and the page below.
  - Tables has My tables / All tables / Open only.
- Stock (W-09, W-10, I-01, I-03; migration `20261220000200`): `ingredients`, `recipe_lines` and `stock_movements`. Waiters add a delivery (adds to the count) or a recount (replaces it), and set each ingredient's low-stock level. Each change is logged with who made it. Sample ingredients are in `supabase/sample-stock.sql`. **Still to build for M2:** orders taking their recipes off stock (I-02), sold out on the menus (I-04) and the bar and kitchen low-stock alerts (B-05).

## Kiosk and staff screens v2 (22 Dec)

Agreed with the user on 22 Dec from the "Celebr8Lyfe v2" Figma sections (file `96LTxU21fpcHUQ1bzdlF9Z`). Client approval is pending as a change request (PRD Decisions log, 22 Dec). Where this section differs from older text here, in `docs/AGENTS.md` or in the PRD, this section wins.

- **Kiosk flow:** home → menu, a drink page or Create Your Drink → Checkout → Payment → Paid.
  - Checkout asks for the **name only**: no phone number and no seat. Every kiosk order is collected at the bar (`seat = 'bar'`; the server accepts nothing else). The order is listed above the name, with steppers.
  - Any waiter can serve a kiosk order (user, 22 Dec). It belongs to no table, so its alerts (Pay at the bar, Ready to serve) go to every waiter and the manager. Whoever takes the payment or taps Served clears it on every waiter tablet, the bar and the kitchen, without a reload.
  - Payment shows **bank transfer first**: the exact total, then the one-time account and its countdown. "Pay on your phone instead" switches to the QR.
  - "Pay at the bar" opens a confirm sheet ("Send to the bar"). There is no Pay at the bar on Checkout.
  - Back on the payment page cancels the order and returns to Checkout with the cart kept.
  - A transfer of the wrong amount is refused by `confirm_paystack_payment` and logged (`audit_log`, `payment.amount_mismatch`). The kiosk reads that log (`KioskOrderView.mismatch`) and shows "That transfer didn't match", with the account again. The simulator has "Simulate wrong amount" (₦500 short).
  - Paid shows the order number and "Collect it at the bar". There is **no points panel for now**. "This receipt is on your phone too" shows only after paying from the QR.
  - The home screen offers Order Now, Create Your Drink, Book an Experience (Coming soon) and VIP Membership (Coming soon), then "Tonight's best sellers" (hidden on the 13" iPad). Store Services is gone. The header is the logo only. The order bar (Start over, Checkout) sits at the bottom of the home and menu pages once something is added.
  - Guest-facing copy names the ways to pay as "Card or transfer" ("Card or transfer · no cash"), never USSD (user, 22 Dec).
  - The kiosk has no cart page. Its old cart, Store Services, membership and item-sheet components are removed.
- **v2 look on the kiosk and staff screens**, scoped by `[data-screen="kiosk"]` and `[data-screen="staff"]` in `globals.css` so the table QR keeps its own tokens:
  - surfaces #141311 / #1C1A17, lines #2A2722, text #F5F2EA, muted #A39E93 (#B4AEA2 on staff screens), and Plus Jakarta Sans;
  - `tint` buttons are gold text on #252013, `secondary` buttons are #2A2722 with #E8E4DA text;
  - status pills (`components/ui/pill.tsx`: ok, gold, neutral, warn, bad) replace the old badges;
  - kiosk sizes are the design's px ÷ 23.2 in rem (`app/kiosk/_components/chrome.tsx`).

  This replaces "black and white lead" and "no icons" for these screens: the v2 home rows carry a chevron.
- **Waiter tablet:**
  - The header reads "Who's serving: {name}". Page tabs are gold-tinted when active.
  - A slim summary line: tables open, ₦ on the floor, alerts waiting.
  - Table cards show a serif number, one pill for the most urgent state (Confirm first order, Calling you, Bill requested, Ready to serve, New order, Open, Free), "{Waiter}'s table", and Open table or Review order.
  - The alert tray has "Needs you" and "Earlier" (Being prepared).
  - Staff text is at least 14 px.
- **Bar and kitchen:**
  - The header has the time, a Live / No connection pill and "{name} · Sign out".
  - The board has three columns:
    - **New:** gold outline and a New pill, with Start and Ready.
    - **Started:** a Preparing pill and a green Ready; the timer chip turns amber at 8 min and red at 15.
    - **Ready:** kiosk orders waiting to be collected, with Collected.
- **Table QR:**
  - An order tapped while the phone is offline is still held and resent once the connection is back (user, 22 Dec). "Your order wasn't sent" (items marked Not sent, Try again, Back to menu, cart kept) shows only if a send fails outright.
  - The remove-blocked sheet reads "{Item} can't be removed / It's already gone to the bar, so it can't come off the bill from here. If something's wrong, your waiter can help."
  - Every table QR page follows the v2 frames in the "Celebr8Lyfe v2 · Table QR" section (user, 22 Dec: menu first, then "do the other pages"). The page root sets `data-v2` for the v2 tokens; building blocks are in `app/t/[token]/_components/ui.tsx`. This replaces the 17 Dec Figma's sizes and sheets above; its flows and copy still hold unless listed here.
    - Header: logo and "Table N", Call waiter as a tint button, a hairline under it (69 px on a phone, 77 on a tablet).
    - Pages: 16 px sides on a phone; on a tablet a centred 640 px column. A 40 px back square and a serif title (32 px, 40 on a tablet). Cards are #141311 with a #2a2722 edge and 16 px corners; buttons have 12 px corners.
    - Every step is its own page: drink details, Create Your Drink, Your order, the bill, Summary, waiting, turned down, not sent, the receipt and Coming soon. Back returns to the page the guest came from. Only confirmations (call waiter, remove, start my own bill, join to call the waiter) are bottom sheets.
    - Menu: Create Your Drink (tint) beside the title, "Drinks are with the bar, food with the kitchen.", 36 px chips, rows with the text left and a 96 px photo (112 on a tablet) with Add or − 1 + under it.
    - Your order shows the Join Table card in place of Send order until the guest has joined ("Join and send order").
    - Bill lines carry a status pill (Waiting, Confirmed by waiter, Sent to the bar/kitchen, Being prepared, Ready, Served) and a gold Remove link. "Start my own tab instead" asks "Start your own bill?" (Start my own bill / Cancel). Once the waiter is bringing the POS, the bill lists every Bill N as Paid or Still to pay, with "Change how we pay".
    - Bottom right: "N items • View order" (dark pill) while browsing, beside "₦X • Bill" (gold pill; "₦X left • Bill" once payment is requested). The bill pill is hidden on the bill page and Summary.
    - Call waiter works before joining (user, 22 Dec). The call belongs to the table: one waits per table, it names the guest and their tab when they've joined ("Table 5: Ada asked for help"), and otherwise says "a guest". "Waiter is coming" shows to everyone at the table until the waiter answers. Migration `20261222000100` (`guest_call_waiter`). Until it's applied on Supabase, a guest who hasn't joined is asked to join first.
    - Not built from the v2 frames yet: the sold-out row (waits for I-04), the receipt's points card (waits for membership points) and the Reserved page (waits for reservations, R-05).

## Guests (17 Dec)

- At the table and (from 19 Dec) the kiosk, the name is required and the **phone number is optional**. A number, when given, is still unique and finds the returning guest; a guest without one is a new guest each time and is kept on their tab by their session cookie. They can't collect rewards without a number. Migration `20261217000100` (makes `guests.phone` nullable; `upsert_guest(null, name)` makes a new guest). Until it's applied on Supabase, a name-only join asks for a number. The kiosk no longer asks for a phone number (22 Dec).

## PWA (started 13 Dec)

- The kiosk, waiter, bar and kitchen screens each have their own manifest (`public/manifests/*.webmanifest`, linked from each page's metadata), so each installs as its own app that opens on its own screen. The table QR has none. Icons come from `scripts/make-icons.mjs`: a placeholder "C8" until the client's logo arrives.
- Taps made offline use Next's `experimental.useOffline`: server actions and navigations wait and resend once the connection is back, while the page stays open. `ConnectionBanner` shows "No connection" from `useOffline()` or the browser's offline flag.
- Service worker (13 Dec): hand-written `public/sw.js`, not Serwist (Serwist's Turbopack setup wasn't worth the risk the day before the demo; revisit after launch). Registered by `components/pwa/service-worker.tsx` in production builds only. It keeps the last good copy of each screen (network first), `/_next/static` (cache first) and photos (stale while revalidate), with `public/offline.html` as the last resort. RSC and `/api` requests are never cached. Bump `VERSION` in `sw.js` when changing what's cached.
- Held taps: when a server action fails offline on `/waiter`, `/station/*` or `/t/*`, the worker stores it in IndexedDB. If that screen is still open, Next resends it itself and the worker drops its copy; if the screen was reloaded or closed, the worker resends it when the connection returns. Kiosk taps are never held, so a kiosk order can't reach the bar after the guest has gone. Check with `scripts/check-service-worker.ts` against a production build.
- Web push (13 Dec): waiter tablets subscribe via `PushBanner` (production, and on iPad only from the Home Screen app). `rpc()` in `lib/supabase/server.ts` calls `sendPendingPushes()` (`lib/push.ts`) in `after()`, which claims unpushed alerts (`alerts.pushed_at`) in one UPDATE and sends each once to the table's waiter, or to every waiter and manager when the alert has no waiter. Keys: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Migration `20261213000100`.

## Lounge devices (13 Dec)

- `/kiosk`, `/waiter` and `/station/*` open only on devices set up once at `/setup` with `DEVICE_SETUP_CODE` (a signed 400-day cookie, `c8_lounge`). `proxy.ts` shows any other device a neutral "scan the QR code on your table" page, and refuses POSTs there. Staff sign-in and every kiosk action also check the device (`requireLoungeDevice`), since server actions can be posted to any path. A guest's phone can reach only its own table page.
- Browser tests run as a lounge device (`e2e/global-setup.ts` writes the cookie). A test that plays a guest's own phone starts without cookies.

## Devices and layouts

| Screen | Device | Design viewport (CSS px) |
| --- | --- | --- |
| Table QR `/t/[token]` | Guest phone | 360–430 wide; design at 390 × 844 |
| Waiter `/waiter` | iPad Pro | 834 × 1194 (11") and 1024 × 1366 (12.9"/13"), both orientations |
| Stations `/station/[station]` | iPad Pro layout | Same as waiter, mainly landscape |
| Kiosk `/kiosk` | 21.5" or 27" portrait touchscreen, a tablet-like device | 1080 × 1920 and 1440 × 2560 |

- The kiosk is a large portrait touchscreen, not the small Android tablet the PRD assumed. Give it its own large-format layout, not a stretched tablet one. Guests stand at arm's length, so keep the main actions in the lower two-thirds of the screen and make tap targets well above 44 px (aim for 72 px or more).
- The kiosk page also fills a landscape window (laptops, demos): two columns on the home screen, a 3–4 column menu, and centred content elsewhere. The portrait layout is still the main target.
- The kiosk is being tested on a 13" iPad in portrait (1024 × 1366, from 13 Dec): there it fills the width with ≈19px type, a 3-column menu with Add under each item, and a shorter Cocktail of the Month photo. The `tablet-portrait` variant (portrait, at least 2:3) in `globals.css` drives this; the 9:16 kiosk screens are unchanged.
- Kiosk checkout (v2, 22 Dec) asks for the name only, on a large on-screen letter keyboard (`components/ui/letter-keyboard.tsx`, so the iPad's own keyboard never opens). See "Kiosk and staff screens v2" above. The 13 Dec phone, name and seat steps are gone.
- Test every screen at its sizes above before calling it done.

## Design direction

- **Intuitive first.** Use patterns guests and staff already know from restaurant ordering systems:
  - **Kiosk:** large photo tiles, a category rail, and a cart bar that stays visible with its total.
  - **Table QR:** sticky section tabs, items open in a bottom sheet, and the floating bill button.
  - **Waiter:** a floor grid with a colour per table status, and an alert tray that stays until acknowledged.
  - **Stations:** ticket cards in order of arrival, a timer that turns amber then red, and one tap to mark Ready.

  Nobody should need training to place an order.
- **Black and white lead, gold is the accent.**
  - Most surfaces, text and buttons are black or white, plus neutral greys.
  - Gold `#c9a84c` is the one colour (changed 9 Dec at the owner's request for "a bit of colour"): it fills the main action on each screen and selected or active states, and a soft gold tint (`bg-gold-soft`) marks other choices. Text and surfaces stay black, white and grey. Don't add other brand colours.
  - Status colours (amber, red, green) are for state only, never decoration.
- **Don't take design from the lounge's current website.** The owner dislikes it. Don't use its layout, fonts (Cormorant, Syne, Space Mono), extra-wide letter-spacing, grain overlay or ornamental styling. Only its drink photos are reused, as sample content.
- **Look and feel:** a calm, product-grade interface, not a marketing page.
  - Type: Geist Sans for everything, with tight tracking on large headings. Use Geist Mono or tabular figures for prices, order numbers and timers. Exception (agreed 10 Dec): page headers on the table QR ("Menu" and the other sub-page titles) use Instrument Serif (`font-display`), slightly larger. Don't spread it to body text or buttons.
  - Back buttons are a left-arrow icon (`IconArrowLeft`), not the word "Back".
  - The logo in every screen's header is a button back to that screen's start (`components/ui/wordmark.tsx`), agreed 13 Dec: kiosk home (cart kept), table home, the waiter floor (closes any open panel), the top of the bar or kitchen board. Not on the kiosk payment screen.
  - Create Your Drink uses the 2D SVG glass (`components/ordering/glass.tsx`): a glass per base (tall, tumbler for whisky, coupe for tequila), blended colour bands, liquid surface, ice, bubbles. A three.js 3D glass was tried on 10 Dec and the owner preferred the 2D one; don't reintroduce 3D unless asked.
  - Shapes: modest corner radius, generous spacing, clear hierarchy, very little decoration. Photography carries the mood.
  - Buttons (agreed 9 Dec, second round): solid blocks, no outlines, no icons, `rounded-xl` (about 12px), never pills. The main action is filled gold with black text (`primary`), other choices that lead somewhere use the soft gold tint (`tint`), and utility controls (Back, steppers, keypad, seats) are neutral grey blocks (`secondary`). Choice menus are full-width `RowButton`s: large left-aligned label with a short hint below. On the kiosk home the four options stack vertically and share the space left on screen. Icons are only for state (a tick on a chosen option or a paid order), never decoration.
  - Everything must read in low light on touch screens.
