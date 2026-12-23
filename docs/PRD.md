# The Experience Hub — Product Requirements (PRD)

**Frozen on 19 Dec 2026.** This is the agreed scope, matching the client version attached to the agreement as Schedule 1. Any change after this date is a change request under clause 6.2 of the agreement: quoted, approved in writing, then added to the Decisions log with its date.

Updated 19 Dec 2026 for the contract: inventory, reservations and real membership points are added and ready on Tue 22 Dec (M2); the manager dashboard goes live on Thu 14 Jan 2027, two weeks after launch (M3); WhatsApp messages and printing are out. Every decision is folded into the sections below and listed with its date in the Decisions log at the end.


## Overview

The Experience Hub is one ordering and service system for Celebr8Lyfe, built as a progressive web app (PWA). Guests order from a kiosk or their table, and staff see and serve orders on tablets and screens. Inventory, reservations and membership points follow in Milestone 2, and the manager dashboard in Milestone 3, after launch. The MVP was demonstrated to stakeholders on dummy data on Mon 14 Dec 2026. M1 and M2 are ready on Tue 22 Dec, staff are trained on Wed 23 Dec (and Thu 24 Dec if needed), and the restaurant launches with the system on Thu 31 Dec 2026. Maintenance runs for 4 months after the last milestone is accepted, and handover takes place during its first month.

Problem. At busy hours guests wait to order and to pay, undecided guests stick to what they know, and apart from POS payment records the lounge collects no guest data, so regulars go unrecognised.

Goals

- Cut waiting: guests order and track their bill without flagging a waiter.
- Help guests choose: best sellers first, Cocktail of the Month, Create Your Drink.
- Make the bill simple: a live running tab, shared or private, settled on the POS.
- Know the guests: build member profiles from paid orders, with consent.
- Keep hospitality human: staff stay in control and one tap away.

Success measures (targets to confirm with the lounge in discovery)

| Measure | How it is tracked |
| --- | --- |
| Share of orders placed through the kiosk and table QR | Orders by channel in reports |
| Time from order sent to order served | Order timestamps |
| Time from bill request to table closed | Table timestamps |
| Members earning points per month | Points ledger (M2) |
| Average spend per table | Sales reports |

## Users and roles

Five roles use the system. Staff sign in; guests never create a password. Manager and admin are one role: the manager has full control, including adding and removing staff, and our team's support logins use the same role.

| Role | Uses | Can do | Signs in |
| --- | --- | --- | --- |
| Guest | Kiosk, table QR on their phone | Browse, order, build a drink, pay at the kiosk by scan or transfer, open or join a tab, split a shared tab, view the bill, ask for help, request the bill, earn membership points (M2) | No: identified by phone number |
| Waiter | Waiter tablet | See tables and tabs, confirm first orders, get ready and help alerts, order for guests, key table bills and pay-at-the-bar orders into the POS and confirm them, request voids, close tables; add and view stock and set low-stock levels (M2) | Yes: PIN on a shared tablet |
| Bar and kitchen | Station screens | See their station's orders, mark Ready or Collected; see low-stock alerts (M2) | Station login, stays signed in |
| Reservation manager | Reservations screen (M2) | Book, edit and cancel reservations and give each a table; nothing else | Yes: PIN |
| Manager (also admin) | Waiter tablet with manager PIN (M1); dashboard (M3) | Everything a waiter can, plus approve voids; from M3 the menu, prices, Cocktail of the Month, Create Your Drink options, adding and removing staff and their PINs, table assignment, recipes and ingredients, membership rules, reports and settings | Yes: manager PIN (M1); email, password and second factor (M3) |

There is no dashboard in the MVP. Our team loads the menu and content, and the manager approves voids on a waiter tablet.

## Scope by milestone

Each milestone is a working release. Build starts Mon 7 Dec 2026. The team stays on through the 31 Dec launch, with holidays on 25 – 26 Dec and 1 Jan.

| Milestone | Build window | Live | Share of work | Includes |
| --- | --- | --- | --- | --- |
| Discovery | 4 – 7 Dec 2026 | Mon 7 Dec | — | Requirements, brand, table layout, POS routine for table bills, the lounge's Paystack business account, contract and deposit |
| M1 · MVP | 7 – 13 Dec | Demo Mon 14 Dec | About 65% | Stakeholder demo on dummy data. Kiosk, table QR, waiter tablet, bar and kitchen screens, installed as PWAs. Ordering, shared and private tabs, split tabs, live bill, Call table waiter. Self-service kiosk payment through Paystack (in test mode for the demo) with a pay-at-the-bar fallback; staff-confirmed POS payments for table bills; voids with manager PIN. Create Your Drink, Cocktail of the Month, VIP membership and rewards on dummy data |
| Launch prep | 15 – 30 Dec | — | Included in M1 | Real menu and prices loaded (received 17 Dec); best sellers, Cocktail of the Month and Create Your Drink options from the lounge by Mon 21 Dec; a moodboard for the menu photo shoot from our team, and the photos from the lounge by Tue 29 Dec; staff training Wed 23 Dec (and Thu 24 Dec if needed); rehearsal 29 – 30 Dec; Paystack live; POS routine set up |
| Restaurant launch | — | Thu 31 Dec | — | Guests order and pay on the system; our team on site |
| M2 · Inventory, reservations and membership | 15 – 21 Dec | Tue 22 Dec 2026 | About 20% | Inventory (stock by ingredient from each item's recipe, low-stock alerts on the bar and kitchen screens, sold out on the menus), the reservations screen and the Reserved table status, membership with real points from launch. Until M3, our team adds staff (including the reservation manager) and sets the membership rules. Staff training on M1 and M2 on 23 – 24 Dec |
| M3 · Manager dashboard | After launch | Thu 14 Jan 2027 (Completion) | About 15% | Menu, prices and availability, photos and stories, best sellers and staff picks, Cocktail of the Month scheduling, Create Your Drink options, live floor view, void approvals, adding and removing staff, table assignment, recipes and ingredients, membership rules, table QR stats, daily sales and payments summary; dashboard training for managers. Book an Experience, once its details are agreed. Testing of the whole system before M3 closes |
| Maintenance | 4 months from completion (14 Jan – 14 May 2027) | — | Included above | Fixes, updates and support. Handover (source code, accounts, guides) takes place during the first month |

Content in the MVP

The 14 Dec MVP is a stakeholder demo of how the system will look and work, so it runs entirely on dummy content (rows flagged is_sample). Real content is needed before the restaurant launch on 31 Dec. The real menu arrived on 17 Dec; the best sellers, Cocktail of the Month and Create Your Drink options are due Mon 21 Dec, and the menu photos, shot to our moodboard, Tue 29 Dec. Our team loads them and deletes every sample row before launch.

- Dummy at the demo, real at launch: menu, drinks, prices and photos; Cocktail of the Month; Create Your Drink bases, flavours and add-ons.
- VIP membership and rewards: dummy at the demo; real points from launch (M2).
- After launch, any item missing from the sheet is hidden, never shown as a sample.

Out of scope

- Cash payments in the system.
- Connecting the system to the POS. For table bills, staff key the amount into the POS and confirm it on the tablet.
- Card entry inside our app. Card details are only ever typed on Paystack's hosted checkout.
- WhatsApp messages of any kind: opt-in, follow-up, review requests and membership invites.
- Printing: receipts and order tickets. Receipts are shown on screen only.
- Store Services: its kiosk page stays “Coming soon”.
- Sales reports beyond the daily sales and payments summary and the table QR stats.
- Reissuing table QR codes, in the system or on request. Each table keeps the sticker it launches with.
- An app-store app. Every screen is a PWA.

## Built as a PWA

Every screen is a progressive web app from one codebase: opened by a link or QR code, installable, and able to ride out Wi-Fi drops.

| Screen | How it runs |
| --- | --- |
| Kiosk | A large portrait touchscreen, 21.5" (1080 × 1920) or 27" (1440 × 2560), installed full screen and locked to the app; staff exit needs a PIN. The page also fills a landscape window (laptops, demos) |
| Waiter tablet | iPad Pro, 11" (834 × 1194) or 13" (1024 × 1366), either orientation. Installed to the home screen; sound and vibration for alerts, and web push notifications so alerts arrive while the screen is off |
| Bar and kitchen | iPad Pro layout, mainly landscape; installed full screen, always on |
| Table QR | Opens straight in the phone's browser from the QR code; nothing to install, no account. Designed for phones 360–430 px wide |
| Manager dashboard (M3) | Opens in any browser; installable on a laptop or tablet |

PWA requirements

- A service worker caches the app shell, menu and images, so screens open instantly and keep working through short drops.
- Actions taken offline (orders, Ready taps, payment confirmations) queue and send automatically on reconnect; screens show a clear reconnecting state.
- Updates go live without an app store: each device picks up the new version on its next reload.
- Passes Chrome's installability checks on Android, and works on current Chrome and Safari for guests.

## Functional requirements

Requirements are grouped by screen. Each has an ID for tracking, an acceptance test and the milestone it ships in; “preview” means the screen is shown but its live data starts in a later milestone.

### Kiosk (express ordering at the entrance)

| ID | Requirement | Acceptance | M |
| --- | --- | --- | --- |
| K-01 | Home screen opens by default: “Welcome to No. 8 Reserve”, a Cocktail of the Month card (photo, name, short line) and four buttons: Order Now, Create Your Drink, Book an Experience, Store Services | No welcome or attract screen. The four options stack in the lower two-thirds of the screen, within reach of a standing guest, with tap targets of 72 px or more. After 45 s idle the kiosk asks “Still there?”, and at 60 s it empties the order and returns home. Cocktail of the Month: dummy at the demo, set by our team for launch, scheduled from the dashboard in M3 | 1 |
| K-02 | Menu shows best sellers first, then the full menu by section | Fixed list: dummy at the demo, set by our team for launch; ranked by sales with staff picks pinned from M3 | 1 |
| K-03 | Drink page: photo, description, ingredients, story, price, add to cart | Add to cart in one tap from menu or page | 1 |
| K-04 | Quick checkout: phone number (optional since 19 Dec: Skip moves on), name (required; free text, any first name or nickname, not a unique username), seat (table number or “at the bar”) | Checkout in under 2 taps after the cart; a returning guest is recognised by phone and their name is filled in | 1 |
| K-05 | Payment screen: items, a service charge line covering the payment fee, and the total, with two ways to pay side by side. Pay on your phone (main option): a QR code opens Paystack checkout on the guest's phone for card, transfer or USSD. Transfer from your bank app: a one-time account number, bank and account name for this order only | Both belong to one Paystack payment; whichever completes first marks the order Paid and closes the other. No staff step. Paystack test mode for the demo, live from launch; until the test keys arrive, a built-in simulator stands in, labelled “Demo mode · no real payment” | 1 |
| K-06 | Paid confirmation: order number, “with the bar”, receipt on screen (service charge shown); the guest's phone shows the same after a scan payment | Kiosk switches within 2 s of Paystack's confirmation; returns home after 15 s | 1 |
| K-07 | Payment screen timing and errors: held for 5 minutes, then “Still paying?” before cancelling; transfer account shows its countdown; a wrong transfer amount is explained with the other options offered | A guest mid-transfer is never sent home; a payment made after the guest walks away still releases the order | 1 |
| K-08 | Fallback: “Pay at the bar instead” sends the order to the bar marked Unpaid, with no service charge | Shown always; offered automatically when Paystack or the internet is unavailable | 1 |
| K-09 | Create Your Drink: base, extra flavours, add-ons, each priced; the glass fills as choices are made; running total | The glass matches the base and fills with each choice's colour (see Look and feel). Disallowed combinations are greyed out with the reason (“Doesn't go with Lime”), and the server checks them again. The bar sees every selection. Dummy options at the demo, real options loaded for launch, edited in the dashboard from M3 | 1 |
| K-10 | VIP membership and rewards: levels, benefits and points | Dummy data at the demo; from launch, members are recognised by phone and earn real points (M2); our team sets the levels and points rules until the dashboard (M3) | 1, 2 |
| K-11 | Book an Experience and Store Services pages | A “Coming soon” page for each at launch. Book an Experience is built in M3 once its details are agreed (D-10); Store Services is out of scope | 1, 3 |
| K-12 | Dropped on 19 Dec 2026: no WhatsApp opt-in | — | — |
| K-13 | Kiosk locked: guests cannot leave the app | Installed PWA in kiosk lockdown; staff exit needs a PIN | 1 |

### Table QR (guest's phone)

| ID | Requirement | Acceptance | M |
| --- | --- | --- | --- |
| T-01 | Scanning a table QR opens that table's page; home shows a Cocktail of the Month banner and Menu, Create Your Drink, Book the Lounge | No app download, no account | 1 |
| T-02 | Guest enters their name (free text, not a unique username) and, optionally, their phone number once, at their first Send, and joins the table's tab or starts their own | A returning phone number fills in the name; a guest without one is new each time and can't collect points. Rescanning on the same phone returns to the same tab; the name labels their items on a shared tab | 1 |
| T-03 | Cart, then Send order; first order on a table waits for waiter confirmation, later orders go straight to stations | Status shows “Waiting for your waiter to confirm”, then “Sent to the bar and kitchen”. Until the waiter confirms, guests at that table can't send more orders or pay; the server enforces this, not just the screen | 1 |
| T-04 | Live bill: floating button at bottom right on every page, running total; tap for items and each item's status | Labelled “Table's bill” on a shared tab and “Your bill” on a private one. The bill lists Subtotal, Service fee, Consumption tax and Total. Updates within 2 s of any change | 1 |
| T-05 | Remove your own item while the table's first order waits for the waiter | Once an order has gone to the bar or kitchen, Remove is hidden and the server refuses it; only staff can take the item off, by a void | 1 |
| T-06 | Call table waiter button alerts the table's waiter | Alert reaches the waiter tablet within 2 s | 1 |
| T-07 | Ready to pay. Shared tab: one person pays all, or split equally across a chosen number of payers. Private tab: pays own bill | Only once everything on the tab has been served, and the table's first order is confirmed. Waiter is alerted with each amount. Splits include the service fee and tax; the remainder goes to Bill 1, the guest who asked to split (20 Dec). Shares are labelled Bill 1, Bill 2 and so on, never by name. After each payment, the guest and the waiter both see what's left shared among the payers still to pay | 1 |
| T-08 | Receipt shown on the tab after payment | “All paid” with the receipt and POS references, still there after a reload. “Start a new order” opens a fresh tab. No receipt sent on WhatsApp | 1 |
| T-09 | Create Your Drink, membership and rewards, as K-09 and K-10 | As K-09 and K-10 | 1, 2 |
| T-11 | “Start my own tab instead” from the table's bill | A confirmation explains first: new orders go on the guest's own bill, and what's already ordered stays on the table's tab | 1 |
| T-10 | Dropped on 19 Dec 2026, as K-12 | — | — |

### Waiter tablet

| ID | Requirement | Acceptance | M |
| --- | --- | --- | --- |
| W-01 | Table overview: every table, its tabs, totals and status; tap a table to open its order details | Open state lists items, tab and item status | 1 |
| W-02 | Confirm or reject a table's first order | Rejected order returns to the guest with a message | 1 |
| W-02a | New-order alert when a guest adds to a confirmed table | Later orders still go straight to the bar and kitchen; the table's waiter gets “Table 5: Kelechi added 1 × Heineken”, which stays until Got it or until that order is served | 1 |
| W-03 | Ready alerts: “Table 5 drinks ready”, “Kiosk #24, Table 7, food ready” | Sound, vibration and push notification; alert stays until acknowledged and chimes again every 30 s while unhandled | 1 |
| W-03a | Being prepared: when the bar or kitchen taps Start on a table's ticket, the table's waiter is told what was started (“Bar started 2 × Guinness Martini”) | One chime, no 30 s reminder; clears itself at Ready or Served, or with Got it. Kiosk orders raise none | 1 |
| W-04 | Help and bill-request alerts | As W-03 | 1 |
| W-05 | Order on behalf of a guest | Order is tagged to the table and tab chosen | 1 |
| W-06 | Take table payment: amount shown large; staff key it into the POS, then tap Paid and enter the POS reference; split payments taken one by one | Only once everything on the tab has been served. Table closes only at zero balance | 1 |
| W-07 | Unpaid kiosk orders (pay-at-the-bar fallback): list with amount and order number; staff take payment on the POS and tap Paid | Marked Paid with the POS reference before or at collection, from the waiter tablet or the bar screen (the bar ticket shows Unpaid with the amount) | 1 |
| W-08 | Request a void with a reason; manager approves on the tablet with a manager PIN (M1) or in the dashboard (M3) | Item leaves the bill only after approval. Applies to every item once its order has gone to the bar or kitchen, even before the station starts it; there is no plain Remove for staff. A waiter's PIN is refused; a signed-in manager approves without a PIN | 1 |
| W-09 | Inventory: add stock of each ingredient (a delivery or a recount) and view stock levels, with low and sold-out items marked | As I-01 and I-04 | 2 |
| W-10 | Set each ingredient's own low-stock level | As I-03 | 2 |
| W-11 | Reserved tables show the booked time and guest name; the waiter marks the guests as arrived, which opens the table | As R-04 and R-06 | 2 |
| W-12 | Reservation alert: when one of the waiter's tables is reserved, the waiter is notified with the table number, date and time, guest name, party size and notes; also when that reservation is changed or cancelled | A table with no assigned waiter alerts every waiter. Until table assignment is in the dashboard (M3), our team sets each table's waiter | 2 |

### Bar and kitchen screens

| ID | Requirement | Acceptance | M |
| --- | --- | --- | --- |
| B-01 | Orders split by station: drinks to bar, food to kitchen; each sees only its own | An order with both appears on both, each with its own items | 1 |
| B-02 | Order cards show table or order number, items, notes and Create Your Drink selections | No recipes shown | 1 |
| B-03 | Ready (alerts waiter) and Collected (kiosk guest picks up at the bar) | Status updates everywhere within 2 s. An optional Start tap shows the item as Preparing to the guest and waiter, and alerts the waiter (W-03a). Tickets are in order of arrival, with a timer that turns amber at 8 minutes and red at 15. A new ticket chimes and is marked New until it is started. If the browser has sound blocked, the screen asks for one tap to turn it on | 1 |
| B-04 | Dropped on 19 Dec 2026: no printed tickets | — | — |
| B-05 | Low-stock alerts: when an ingredient reaches its low-stock level, the bar and kitchen screens chime and show an alert naming it and how much is left, and again when it runs out | Stays until stock is added (I-03, I-04) | 2 |

### Manager dashboard (M3)

| ID | Requirement | Acceptance | M |
| --- | --- | --- | --- |
| D-01 | Menu control: menu sections, items, prices, availability, photos, stories, ingredients | Change shows on all screens within 5 s; photos uploaded to Cloudinary | 3 |
| D-02 | Approve or decline voids | Waiter notified of the decision | 3 |
| D-03 | Best sellers and staff picks | Pins override ranking | 3 |
| D-04 | Cocktail of the Month scheduling | Switches automatically on the scheduled date | 3 |
| D-05 | Create Your Drink setup: bases, flavours, add-ons, prices, disallowed combinations | Kiosk and QR reflect changes | 3 |
| D-06 | Live floor view: open tables, tabs, totals | Matches waiter tablets | 3 |
| D-07 | Staff and tables: the admin adds and removes staff and sets their role and PIN, and assigns waiters to tables | A removed staff member can no longer sign in; a waiter sees only their assigned tables by default. Reissuing a table's QR is out of scope | 3 |
| D-08 | Daily sales and an end-of-day payments summary | Payments summary checks against the POS settlement. Detailed reports by item, section, channel and hour are out of scope | 3 |
| D-09 | Table QR stats per table and date range: scans, unique scanners, scan-to-tab and scan-to-order rates, orders and revenue | Figures match qr_scans, tabs and payments; export to CSV | 3 |
| D-10 | Book an Experience requests from the kiosk: details to be agreed with the lounge and added here before work starts | To be agreed | 3 |
| D-11 | Members and rewards: levels, points rules, member list | Points visible per member; until M3 our team sets the rules | 3 |
| D-12 | Recipes and ingredients: add ingredients and their units, and set each item's recipe | Stock deductions follow the new recipe from the next order; until M3 our team enters recipes | 3 |

### Inventory (M2)

Stock is counted by ingredient. Each drink, dish and Create Your Drink choice has a recipe: its ingredients and measures (for example 50 ml gin, 25 ml Campari, 1 orange slice). An item sold whole, such as a bottle of wine or a can of soda, is its own ingredient, one per sale. The lounge sends the recipes; our team enters them until the dashboard (D-12). Recipes are never shown on the station screens.

| ID | Requirement | Acceptance | M |
| --- | --- | --- | --- |
| I-01 | Waiters add stock of each ingredient (a delivery or a recount) and view stock levels on the waiter tablet | Each change records who made it and when. An item without a recipe is never limited | 2 |
| I-02 | Each order takes its recipes' ingredients off stock when it reaches the bar or kitchen, Create Your Drink choices included; an approved void or a removed item puts them back | A count never goes below zero | 2 |
| I-03 | Each ingredient has its own low-stock level (for example 2 bottles of one gin, 24 cans of a soda), set by a waiter on the waiter tablet | When an ingredient reaches its level, the bar and kitchen screens show an alert naming it and how much is left; it stays until stock is added | 2 |
| I-04 | Sold out: when an ingredient can't cover one more of an item, that item shows as sold out on the kiosk and table menus and can't be added; a Create Your Drink choice is greyed out the same way | Shows on every screen within 5 s; the item comes back when stock is added | 2 |

### Reservations (M2)

| ID | Requirement | Acceptance | M |
| --- | --- | --- | --- |
| R-01 | A reservations screen for the reservation manager only, who signs in with their own PIN | Other roles can't open it | 2 |
| R-02 | Book a reservation: guest name, phone number, party size, date and time, notes, and a table | A table can't be booked twice for overlapping times | 2 |
| R-03 | Edit or cancel a reservation | Changes show to all staff within 2 s | 2 |
| R-04 | Reserved status: from the moment it's booked, the table shows as Reserved, with the time and guest name, on the waiter tablet and the other staff screens | Clears when the guests arrive and are marked seated, when the reservation is cancelled, or 1 hour after the booked time if nobody arrives (marked no-show) | 2 |
| R-06 | Table QR on a reserved table: the page says the table is reserved, and nobody can order or open a tab there; a physical reserved tag sits on the table as well | Once a waiter or the reservation manager marks the guests seated, the table QR works as usual | 2 |
| R-05 | Day view: the day's reservations in time order, with their tables | Opens on today; other days by date | 2 |

### Membership

| ID | Requirement | Acceptance | M |
| --- | --- | --- | --- |
| L-01 | Membership screens (level, points, rewards) | Dummy data at the demo; from launch each member sees their own level and points (M2) | 1, 2 |
| L-02 | Membership recognised by phone number; points per paid order to the payer | Points accrue on payment, not on order | 2 |
| L-03 – L-05 | Dropped on 19 Dec 2026: WhatsApp opt-in, follow-up and review page | — | — |

### Printing

Dropped on 19 Dec 2026: receipts and tickets are not printed, so P-01 – P-03 and B-04 are out of scope. Receipts are shown on screen.

## Look and feel

Agreed with the lounge owner during the M1 build (8–10 Dec 2026). Nothing is taken from the lounge's current website: its layout, fonts and ornamental styling are not used, only its drink photos as sample content.

Principles

- Intuitive first: patterns guests and staff already know from restaurant ordering, so nobody needs training to order.
  - Kiosk: large photo tiles, a category rail, and an order bar that stays visible with its total.
  - Table QR: sticky section tabs, items open in a sheet from the bottom, and the floating bill button.
  - Waiter: a floor grid with a colour per table status, and an alert tray that stays until acknowledged.
  - Stations: ticket cards in order of arrival, a timer that turns amber then red, and one tap to mark Ready.
- A calm, product-grade interface, not a marketing page. Photography carries the mood; very little decoration.
- Everything reads in low light on touch screens.

Colour and type

- Black and white lead, with neutral greys. Gold (#c9a84c) is the one colour: it fills the main action on each screen and the selected or active state, and a soft gold tint marks other choices.
- Amber, red and green are for status only, never decoration.
- Geist Sans for everything, with tabular figures for prices, order numbers and timers. On the table QR, page titles (“Menu” and the other page headers) use Instrument Serif, slightly larger.

Buttons

- Solid blocks with a modest corner radius (about 12 px); no outlines, no pills, no decorative icons.
- The main action is gold with black text; other choices that lead somewhere use the soft gold tint; utility controls (steppers, keypad, seat choice) are grey.
- Choice menus are full-width rows: a large label with a short hint below. On the kiosk home the four options stack and share the space left on screen.
- Back is a left-arrow icon, not the word “Back”. Icons otherwise only show state, such as a tick on a chosen option.

Create Your Drink glass

The builder shows a drawn (2D) glass that fills as the guest chooses. A 3D glass was tried on 10 Dec, and the owner preferred the 2D one.

| Base | Glass |
| --- | --- |
| Bourbon, whisky, scotch, brandy, cognac | Short tumbler (rocks glass), with ice |
| Tequila, mezcal | Coupe, served up (no ice) |
| Everything else (vodka, gin, white rum, no spirit) | Tall glass (highball), with ice |

- The base fills about half the glass; each flavour adds a band in its own colour (stored on the option), and the bands blend into each other.
- The drink has a liquid surface, shading and highlights on the glass.
- Add-ons show too: soda adds bubbles rising and a pale top, honey a golden top layer, shimmer a sparkle, mint a sprig, and a chilli rim a red rim.
- Before a base is chosen the glass is empty, with a “Pick a base” hint.

## Business rules

These rules decide behaviour wherever two screens could disagree.

Tabs

- A table opens when its first guest scans the QR or a waiter opens it; it is assigned to that table's waiter.
- A table holds one shared tab and any number of private tabs. Guests see only the tab they are on; waiters and the manager see all.
- Every order line is tagged with the guest who placed it, even on a shared tab.
- A guest can move to a private tab mid-visit; earlier orders stay on the shared tab. The screen asks for confirmation first and explains this.
- A shared tab is called “Table's bill” and a private tab “Your bill”.
- A table closes only when every tab on it has a zero balance; it then shows as free.

Ordering

- Kiosk orders are paid first, then made. Table orders are made first, then paid.
- A table's first order needs waiter confirmation; later orders on that table go straight to stations. Until it is confirmed, guests at that table can't send more orders or pay.
- Drinks route to the bar, food to the kitchen; an order with both is split by line.
- A guest may remove their own line only while the table's first order waits for the waiter. Once an order has gone to the bar or kitchen, only staff can take a line off, and only by a manager-approved void, even if the station hasn't started it.

Payments

- No cash. Guests pay by card, transfer or USSD.
- Kiosk orders are paid on the kiosk through Paystack, by scanning the QR or by transfer to the one-time account. Paystack confirms by webhook, and the order goes to the stations automatically with no staff step.
- Kiosk payments add a service charge line that covers Paystack's fee, worked out with Paystack's fee formula so the lounge receives the full order amount. It shows before payment and on the receipt. Pay-at-the-bar orders carry no service charge. Table bills don't carry it either; they carry the service fee and tax below.
- Table bills (table QR and waiter tabs) add a 10% service fee and a 5% Lagos consumption tax, both worked out on the subtotal and rounded half up to the kobo. The bill shows Subtotal, Service fee, Consumption tax and Total. The rates are copied onto each tab when it opens, so a later rate change never alters an open or past bill. The tab total, splits, the POS payment amount and closing the table all include them. Kiosk orders don't get them.
- Each kiosk order has exactly one Paystack payment; the webhook is verified by its signature and processed once per reference, so a repeated confirmation never double-releases an order.
- Table bills are paid on the lounge's POS. Staff key the amount shown on the tablet into the POS, and once it approves, tap Paid and enter the POS reference.
- Pay-at-the-bar kiosk orders follow the table rule: POS, then Paid with the reference.
- Every payment records amount, service charge, method, channel (Paystack or POS), status (Awaiting payment, Paid, Failed, Cancelled), reference and who or what confirmed it.
- A kiosk order is released to stations only on Paid, except a pay-at-the-bar order, which goes to the bar marked Unpaid.
- Shared tab: one person pays all, or the balance splits equally across a chosen number of payers. Private tab: the owner pays. Both ship in M1.
- From M3, the end-of-day summary shows POS and Paystack payments separately, to check against the POS settlement and the Paystack settlement (paid out the next working day).

Voids

- A waiter requests a void with a reason; the item stays on the bill until a manager approves (manager PIN on the tablet in M1, dashboard from M3).
- Declined voids return to the waiter with the manager's note. All voids are logged.

Receipts and messages

- Receipts are shown on the kiosk screen or the guest's tab. They are not printed or sent on WhatsApp.
- The system sends guests no messages. A phone number given at checkout is not consent to message.

Loyalty

- Members are recognised by phone number; no sign-up form.
- Points go to whoever paid, for the amount they paid (service charge excluded), on payment. Membership is dummy at the demo; real points start at launch (M2).

Content

- The build and the 14 Dec stakeholder demo run on dummy content (rows flagged is_sample).
- The lounge sends the real menu, prices, photos, Cocktail of the Month and Create Your Drink options by Mon 21 Dec; our team loads them and deletes all sample rows by Mon 28 Dec, ahead of the 31 Dec launch.
- From M3 the manager edits all content in the dashboard.

## Order lifecycle

Kiosk orders are paid before they are sent; a table's first order is confirmed by the waiter, and every later order goes straight to the stations.

(Diagram in the online PRD.)

Tables move Free → Open → Bill requested → Free; a table becomes free only when every tab on it reaches a zero balance.

## Integrations

The MVP has one payment integration, Paystack, for self-service kiosk payment. Table bills stay on the lounge's POS. Other services join in later milestones.

| Service | Used for | How | M |
| --- | --- | --- | --- |
| Supabase | Database, live updates, logins | Core platform from day one; M1 uses seeded dummy data | 1 |
| Cloudinary | Drink and Cocktail of the Month photos | Dummy images in M1; signed uploads from the dashboard in M3. Screens request resized, compressed versions, which the PWA caches for offline use | 1 |
| Paystack | Kiosk payment | A Next.js server action creates one transaction per kiosk order: its checkout link is shown as the QR, and a Pay with Transfer charge gives the one-time account. A Next.js route receives the webhook and marks the order Paid. Needs the lounge's own Paystack business account | 1 |

Fallbacks

- Paystack unavailable: the kiosk offers Pay at the bar; orders go to the bar marked Unpaid. A missed webhook is caught by checking the transaction status by reference.
- Internet drops: the PWAs keep working from cache and queue actions until the connection returns.

## Data model

The schema below is the Supabase Postgres design. All M1 tables exist from day one. Through the build and the 14 Dec demo they hold dummy data (rows flagged is_sample); every sample row is deleted and real content loaded before the 31 Dec launch.

Conventions

- Every id is uuid primary key default gen_random_uuid().
- Timestamps are timestamptz, with created_at default now().
- Money is stored as integer kobo (*_kobo), never as floats.
- fk → table means a foreign key to that table's id.
- Row-level security is on for every table.
- Order lines and payments copy names and prices at the time of ordering, so later menu edits never change past bills.

Enums

| Enum | Values |
| --- | --- |
| staff_role | waiter, bar, kitchen, manager (manager includes admin rights), reservations (M2) |
| table_status | free, open, bill_requested |
| tab_type | shared, private |
| tab_status | open, closed |
| station | bar, kitchen |
| order_channel | kiosk, table, waiter |
| order_status | awaiting_payment, awaiting_confirmation, sent, completed, rejected, cancelled |
| line_status | sent, preparing, ready, served, collected, removed, voided |
| payment_channel | paystack, pos |
| payment_method | card, transfer, ussd |
| payment_status | awaiting, paid, failed, cancelled |
| void_status | pending, approved, declined |
| alert_type | confirm_order, ready, help, bill_request, unpaid_kiosk, void_request, low_stock (M2), reservation (M2) |
| drink_option_type | base, flavour, add_on |

```
erDiagram
  staff ||--o{ tables : "assigned to"
  tables ||--o{ tabs : has
  tables ||--o{ qr_scans : "scanned at"
  tabs ||--o{ tab_guests : has
  guests ||--o{ tab_guests : joins
  tabs ||--o{ orders : holds
  guests ||--o{ orders : "places (kiosk)"
  orders ||--|{ order_lines : contains
  menu_items ||--o{ order_lines : "ordered as"
  order_lines ||--o{ order_line_options : has
  drink_options ||--o{ order_line_options : "chosen as"
  drink_options ||--o{ drink_option_rules : "blocked with"
  menu_sections ||--o{ menu_items : groups
  tabs ||--o{ payments : "paid by"
  orders ||--o| payments : "paid by (kiosk)"
  payments ||--o{ payment_events : logs
  order_lines ||--o| voids : "may have"
  staff ||--o{ voids : "requests / decides"
  staff ||--o{ alerts : receives
  guests ||--o| members : "may be"
  members ||--o{ points_ledger : earns
  payments ||--o{ points_ledger : awards
  menu_items ||--o{ featured_drinks : featured
```

### People and floor

staff (M1)

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| auth_user_id | uuid | fk → auth.users, unique, nullable (managers use email login) |
| name | text |  |
| role | staff_role |  |
| pin_hash | text | hashed tablet PIN; manager PIN approves voids |
| active | boolean | default true |
| created_at | timestamptz |  |

tables (M1)

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| number | integer | unique; the number printed on the table |
| section | text |  |
| status | table_status | default free |
| qr_token | text | unique random string; the QR code opens /t/{qr_token} |
| qr_rotated_at | timestamptz | nullable; unused, since QR codes are never reissued |
| assigned_staff_id | uuid | fk → staff, nullable |
| created_at | timestamptz |  |

Why the QR uses a token and not the table number: a link like /t/5 can be changed by hand to /t/6, letting anyone order onto another table's tab from anywhere. A random token can't be guessed. QR codes are not reissued (dropped on 19 Dec, in the system and on request), so each table keeps its token.

qr_scans (M1) — one row per scan, for table QR stats

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| table_id | uuid | fk → tables |
| qr_token | text | token that was scanned |
| device_id | text | anonymous id kept in the guest's browser; counts unique scanners |
| guest_id | uuid | fk → guests; filled once the guest enters their name and phone number |
| tab_id | uuid | fk → tabs; filled when the guest joins or opens a tab |
| scanned_at | timestamptz |  |

The /t/[token] route writes a row each time the page opens from a QR. Table stats then come from plain queries: scans per table per day, unique scanners (distinct device_id), scan-to-tab rate (rows with tab_id), scan-to-order rate (those tabs with table orders), and orders and revenue per table through tabs.table_id.

guests (M1)

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| phone | text | unique, E.164 (+234…); the guest's identity |
| name | text | required; free text, not unique (any first name or nickname). Shown on the tab, waiter tablet and alerts; the latest name entered for a phone replaces the old one |
| created_at | timestamptz |  |

### Tabs

tabs (M1)

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| table_id | uuid | fk → tables |
| type | tab_type | one open shared tab per table (partial unique index) |
| status | tab_status | default open |
| owner_guest_id | uuid | fk → guests, required for private tabs |
| split_count | integer | nullable; set when a shared tab splits equally |
| service_fee_bps | integer | default 1000 (10%); copied when the tab opens |
| consumption_tax_bps | integer | default 500 (5%); copied when the tab opens |
| opened_at | timestamptz |  |
| closed_at | timestamptz | nullable; set at zero balance |

tab_guests (M1)

| Column | Type | Notes |
| --- | --- | --- |
| tab_id | uuid | fk → tabs; pk with guest_id |
| guest_id | uuid | fk → guests |
| joined_at | timestamptz |  |

### Menu and Create Your Drink

menu_sections (M1) — the menu's sections (Cocktails, Wines, Grills…); not the floor sections on tables.section

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| name | text |  |
| default_station | station | where its items route |
| sort_order | integer | order of sections on the menu: 1 first |
| is_sample | boolean | true for dummy rows; deleted before launch |

menu_items (M1)

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| section_id | uuid | fk → menu_sections |
| name | text |  |
| description | text |  |
| ingredients | text |  |
| story | text |  |
| price_kobo | integer |  |
| photo_public_id | text | Cloudinary public id; image URLs are built from it at the size each screen needs |
| station | station | nullable; overrides the section's default |
| available | boolean | default true |
| is_staff_pick | boolean | default false |
| is_sample | boolean | true for dummy rows; deleted before launch |
| created_at | timestamptz |  |

drink_options — Create Your Drink choices (M1: dummy at the demo, real from launch; edited in the dashboard from M3)

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| type | drink_option_type | base, flavour or add_on: which builder step it appears in |
| name | text |  |
| price_kobo | integer | added to the running total when tapped |
| color | text | hex colour the option pours as in the Create Your Drink glass |
| available | boolean | false hides it when the bar runs out |
| sort_order | integer | position within its step: 1 shows first, then 2, and so on. The manager reorders by changing it, so the bar's favourites can lead |
| is_sample | boolean | true for dummy rows seeded for the MVP; every true row is deleted when the real options are entered before launch |

drink_option_rules — blocked combinations (M1)

| Column | Type | Notes |
| --- | --- | --- |
| option_id | uuid | fk → drink_options; pk with disallowed_option_id |
| disallowed_option_id | uuid | fk → drink_options |

Each row is one pair of options that can't go in the same drink. For example, a row for Lime and Cream means that once a guest picks Lime, Cream greys out (and the other way round), because citrus curdles cream. The check runs both ways, so each pair is stored once. The server checks the rules again when the order is sent, so a blocked drink can never reach the bar.

featured_drinks — Cocktail of the Month (M1: dummy at the demo, set by our team for launch; scheduled from the dashboard in M3)

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| menu_item_id | uuid | fk → menu_items |
| headline | text | short line on the card |
| start_date | date |  |
| end_date | date | no overlapping ranges |

### Orders

orders (M1)

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| order_number | integer | daily sequence shown to guests (#24) |
| channel | order_channel |  |
| status | order_status |  |
| tab_id | uuid | fk → tabs; required for table and waiter orders |
| guest_id | uuid | fk → guests; the kiosk guest or the table guest who sent it |
| seat | text | kiosk only: table number or “bar” |
| pay_at_bar | boolean | kiosk fallback, default false |
| placed_by_staff_id | uuid | fk → staff; waiter orders |
| confirmed_by_staff_id | uuid | fk → staff; a table's first order |
| confirmed_at | timestamptz | nullable |
| created_at | timestamptz |  |

order_lines (M1)

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| order_id | uuid | fk → orders |
| menu_item_id | uuid | fk → menu_items; null for a Create Your Drink line |
| item_name | text | copied at ordering |
| unit_price_kobo | integer | copied at ordering, options included |
| quantity | integer | > 0 |
| station | station |  |
| status | line_status | default sent |
| notes | text | nullable |
| placed_by_guest_id | uuid | fk → guests; who ordered it on a shared tab |
| preparing_at, ready_at, served_at | timestamptz | nullable; for timings |
| created_at | timestamptz |  |

order_line_options (M1)

| Column | Type | Notes |
| --- | --- | --- |
| order_line_id | uuid | fk → order_lines; pk with drink_option_id |
| drink_option_id | uuid | fk → drink_options |
| option_name | text | copied at ordering |
| price_kobo | integer | copied at ordering |

This is the record of what went into each Create Your Drink. A normal menu item fits in one order line, but a built drink has no single menu item to point at, so its order line has menu_item_id null and this table holds one row per choice in it. For example, a drink of Vodka (₦3,000), Passion fruit (₦500) and an Extra shot (₦1,500) is one order line at ₦5,000 with three rows here.

- The bar screen lists these rows under the drink, so the bartender knows exactly what to make.
- The live bill and receipt can show the breakdown.
- Names and prices are copied at ordering, so a later price change or rename never alters a past bill.
- From M3, reports count which bases and flavours are picked most.

Each option appears once per drink (the key is the line plus the option); a double is an Extra shot add-on, not the base twice.

voids (M1)

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| order_line_id | uuid | fk → order_lines, unique |
| reason | text |  |
| status | void_status | default pending |
| requested_by_staff_id | uuid | fk → staff |
| decided_by_staff_id | uuid | fk → staff, manager; nullable |
| manager_note | text | nullable |
| requested_at, decided_at | timestamptz |  |

### Payments

payments (M1)

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| tab_id | uuid | fk → tabs; table payments |
| order_id | uuid | fk → orders; kiosk payments. Exactly one of tab_id or order_id (check constraint) |
| payer_guest_id | uuid | fk → guests, nullable |
| amount_kobo | integer | the order or bill amount, before any service charge |
| service_charge_kobo | integer | default 0; covers Paystack's fee on kiosk payments |
| channel | payment_channel |  |
| method | payment_method | nullable until known |
| status | payment_status | default awaiting |
| reference | text | unique; Paystack reference or POS reference |
| transfer_bank, transfer_account | text | Paystack one-time account, nullable |
| expires_at | timestamptz | transfer account expiry, nullable |
| confirmed_by_staff_id | uuid | fk → staff; null when confirmed by Paystack webhook |
| paid_at | timestamptz | nullable |
| created_at | timestamptz |  |

payment_events (M1) — Paystack webhook log

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| payment_id | uuid | fk → payments, nullable |
| provider_event_key | text | unique; makes webhook handling run once |
| event_type | text | charge.success and so on |
| payload | jsonb |  |
| received_at | timestamptz |  |

### Alerts and audit

alerts (M1)

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| type | alert_type |  |
| table_id | uuid | fk → tables, nullable |
| order_id | uuid | fk → orders, nullable |
| target_staff_id | uuid | fk → staff; null means all waiters |
| message | text | “Table 5 drinks ready” |
| acknowledged_by_staff_id | uuid | fk → staff, nullable |
| acknowledged_at | timestamptz | nullable |
| created_at | timestamptz |  |

audit_log (M1)

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| actor_staff_id | uuid | fk → staff, nullable for system actions |
| action | text | void.approved, payment.paid, menu.updated… |
| entity | text | table name |
| entity_id | uuid |  |
| data | jsonb | before and after |
| created_at | timestamptz |  |

### Membership and loyalty

members (M1 dummy for the demo; live in M2)

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| guest_id | uuid | fk → guests, unique |
| level | text |  |
| points_balance | integer | kept in step with points_ledger |
| birthday | date | nullable |
| is_sample | boolean |  |
| joined_at | timestamptz |  |

points_ledger (M2)

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| member_id | uuid | fk → members |
| payment_id | uuid | fk → payments, nullable (manual adjustments) |
| points | integer | positive earn, negative redeem |
| reason | text |  |
| created_at | timestamptz |  |

### M2 additions

ingredients

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| name | text | for example “Tanqueray gin”, “Lime”, “Coca-Cola can” |
| unit | text | ml, g or piece |
| stock | numeric | in its unit; never below zero |
| low_stock_at | numeric | nullable; the level that raises a low-stock alert |
| created_at | timestamptz |  |

recipe_lines — one row per ingredient in a recipe

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| menu_item_id | uuid | fk → menu_items, nullable |
| drink_option_id | uuid | fk → drink_options, nullable (a Create Your Drink choice); exactly one of the two is set |
| ingredient_id | uuid | fk → ingredients |
| quantity | numeric | in the ingredient's unit |

stock_movements

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| ingredient_id | uuid | fk → ingredients |
| change | numeric | positive when stock is added, negative when an order takes it |
| reason | text | delivery, recount, order, void |
| order_line_id | uuid | fk → order_lines, nullable |
| staff_id | uuid | fk → staff, nullable (the waiter who added stock) |
| created_at | timestamptz |  |

reservations

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | pk |
| table_id | uuid | fk → tables |
| guest_name | text |  |
| phone | text | E.164, nullable |
| party_size | integer |  |
| starts_at | timestamptz |  |
| status | text | booked, seated, cancelled, no_show |
| notes | text | nullable |
| created_by_staff_id | uuid | fk → staff |
| created_at | timestamptz |  |

### Relationships

| From | To | Cardinality | Via |
| --- | --- | --- | --- |
| staff | tables | one to many | tables.assigned_staff_id |
| tables | tabs | one to many | tabs.table_id |
| tables | qr_scans | one to many | qr_scans.table_id |
| guests | qr_scans | one to many | qr_scans.guest_id |
| tabs | qr_scans | one to many | qr_scans.tab_id |
| tabs | guests | many to many | tab_guests |
| guests | tabs (private) | one to many | tabs.owner_guest_id |
| tabs | orders | one to many | orders.tab_id |
| guests | orders (kiosk) | one to many | orders.guest_id |
| orders | order_lines | one to many | order_lines.order_id |
| guests | order_lines | one to many | order_lines.placed_by_guest_id |
| menu_sections | menu_items | one to many | menu_items.section_id |
| menu_items | order_lines | one to many | order_lines.menu_item_id |
| order_lines | drink_options | many to many | order_line_options |
| drink_options | drink_options | many to many (blocked pairs) | drink_option_rules |
| menu_items | featured_drinks | one to many | featured_drinks.menu_item_id |
| order_lines | voids | one to zero or one | voids.order_line_id |
| staff | voids | one to many (requester, decider) | voids.requested_by_staff_id, voids.decided_by_staff_id |
| tabs | payments | one to many (splits) | payments.tab_id |
| orders | payments | one to zero or one (kiosk) | payments.order_id |
| guests | payments | one to many | payments.payer_guest_id |
| payments | payment_events | one to many | payment_events.payment_id |
| tables | alerts | one to many | alerts.table_id |
| staff | alerts | one to many | alerts.target_staff_id |
| guests | members | one to zero or one | members.guest_id |
| members | points_ledger | one to many | points_ledger.member_id |
| payments | points_ledger | one to many | points_ledger.payment_id |
| menu_items, drink_options | recipe_lines | one to many | recipe_lines.menu_item_id or drink_option_id |
| ingredients | recipe_lines, stock_movements | one to many | ingredient_id on each |
| tables | reservations | one to many | reservations.table_id |

Store Services is left out until its contents are confirmed in discovery.

## Architecture and stack

One Next.js app serves all five screens as PWA routes and runs the server logic; Supabase provides the database, live updates and logins, and Cloudinary stores and serves the photos. There is no separate back-end service to build or host.

(Diagram in the online PRD.)

| Layer | Choice |
| --- | --- |
| App | Next.js (App Router) and TypeScript, one codebase. Routes: /kiosk, /t/[token], /waiter, /station/[bar or kitchen], /dashboard (M3) |
| PWA | Serwist service worker: installable, offline cache, queued actions, web push for waiter alerts |
| Server logic | Next.js server actions and route handlers: orders, tabs, splits, payment creation and confirmation, voids, webhooks |
| Hosting | Vercel Pro (Hobby is non-commercial) |
| Database | Supabase Postgres, with row-level security so each guest, waiter and station sees only its own data |
| Live updates | Supabase Realtime broadcast: the server sends a short “changed” ping on a topic (a tab, table, station, the floor or the menu), and each screen listening refetches its data from the server. Screens also refetch after a reconnect, when the screen wakes, and every 15–20 s as a safety net |
| Logins | M1: staff PINs checked by the database, then a signed, HttpOnly cookie identifies the staff member; guests get a signed cookie after joining a tab. Browsers never read the database directly: every table denies them, and the server acts after checking the cookie. Manager email login with a second factor in M3 |
| Payments | Paystack for kiosk payment: hosted checkout shown as a QR, Pay with Transfer accounts, signed webhooks |
| Media | Cloudinary for drink and Cocktail of the Month photos: dummy images in M1, uploads from the dashboard in M3; resized and compressed per screen |
| Monitoring | Sentry for errors, uptime alerts |
| Kiosk devices | 21.5" or 27" portrait touchscreens with the kiosk PWA in lockdown |
| Testing | Unit tests (money, drink rules), SQL checks of the database rules, and Playwright browser tests of the kiosk and table QR at each screen size; see docs/TESTING.md |

Why Supabase Realtime and not WebSockets in Next.js: Next.js route handlers have no built-in WebSocket upgrade, and Vercel's helper for it is experimental. Supabase Realtime is managed and needs no server of our own.

## Non-functional requirements

The system has to keep working on a packed Friday night with patchy internet.

| Area | Requirement |
| --- | --- |
| Speed | Screens load in under 2 s on the lounge Wi-Fi (instant from cache after first load); live updates reach other screens within 2 s |
| Offline tolerance (PWA) | Kiosk and tablets keep working from the service worker cache through drops and queue actions for at least 60 s; the guest sees a clear reconnecting state, never a blank screen |
| Installability | Kiosk, waiter and station apps install to the home screen and run full screen; updates apply on next reload without an app store |
| Availability | Vercel Pro and Supabase Pro in production: no sleeping or pausing; daily database backups kept 7 days |
| Capacity | At least 40 open tables and 300 orders an hour without slowdown (confirm peak numbers in discovery) |
| Security | Row-level security on every table; staff roles checked in server actions; PINs for tablets; manager PIN for voids; manager email login uses a second factor; all traffic over HTTPS; table QR tokens can be rotated |
| Privacy | Collect only a name (any first name or nickname) and, optionally, a phone number; no messages sent to guests; guests can ask to be removed; aligned with Nigeria's data protection law |
| Payments | No card data touches our system: cards are typed only on Paystack's hosted checkout. Webhooks verified by signature and processed once per reference. Every POS payment records amount, method, POS reference and who confirmed it |
| Devices | Portrait touchscreen kiosk (1080 × 1920 and 1440 × 2560), iPad Pro for waiters and stations, guest phones 360–430 px wide on current Chrome and Safari. Every screen is tested at these sizes |
| Accessibility | Tap targets at least 44 px (72 px or more on the kiosk); text readable in low light; high-contrast black and white with a gold accent |
| Monitoring | Error tracking and uptime alerts to the team; audit log for voids, payments and menu changes |

## Milestones and acceptance

A milestone is signed off when its acceptance test passes in the lounge with real staff.

| Milestone | Dates | Share of work | Signed off when |
| --- | --- | --- | --- |
| Discovery | 4 – 7 Dec 2026 | — | Requirements agreed, Paystack business account application started by the lounge, POS routine for table bills agreed, content sheet template sent, deposit received |
| M1 · MVP | 7 Dec – demo Mon 14 Dec 2026 | About 65% | Stakeholders see the full flow on dummy data. A kiosk guest pays by scanning the QR or by transfer (Paystack test mode), with the service charge shown, and the order reaches the bar with no staff step; pay at the bar works as the fallback. A table opens shared and private tabs, orders, sees the live bill, splits equally and pays on the POS. Create Your Drink, Cocktail of the Month and membership work on dummy data. Waiter and station screens handle every alert, voids need a manager PIN, and the apps install as PWAs and survive a 60-second Wi-Fi drop |
| Launch prep | 15 – 30 Dec | — | Every role trained on its screens on 23 Dec (and 24 Dec if needed); real content loaded and sample rows deleted before launch; Paystack live; full rehearsal on 29 – 30 Dec |
| Restaurant launch | Thu 31 Dec | — | Guests order and pay on the system; our team on site |
| M2 · Inventory, reservations and membership | 15 – 21 Dec, ready Tue 22 Dec 2026 | About 20% | Orders take their recipes' ingredients off stock; waiters add stock and set low-stock levels, and the bar and kitchen see low-stock alerts; sold-out items can't be ordered; the reservation manager books tables and staff see them as Reserved; members earn real points on payment from launch |
| M3 · Manager dashboard | Live Thu 14 Jan 2027, two weeks after launch; that day is Completion | About 15% | The manager runs menu, prices, Cocktail of the Month, Create Your Drink options, floor view, voids, staff and table assignment, recipes, membership rules, table QR stats and the daily sales and payments summary without our help. Whole-system testing passed before sign-off |
| Maintenance and handover | 4 months from completion (14 Jan – 14 May 2027) | — | Source code, accounts (Supabase, Vercel, Cloudinary, Sentry) and guides handed over during the first month |

## Open questions and risks

Open questions

- Will guests use the MVP on 14 Dec? No. 14 Dec is a stakeholder demo on dummy data; guests start at the restaurant launch on Thu 31 Dec.
- Does the lounge already have a Paystack business account, and can it be verified before 31 Dec? Not sure yet. The demo runs in Paystack test mode; if the account isn't live by launch, the kiosk uses pay at the bar.
- Will the lounge absorb Paystack's fees or add them to the kiosk total? Decided: added as a service charge on kiosk payments (see Payments rules).
- How many POS terminals for table bills, and where? Not sure yet; needed before the 31 Dec launch.
- Peak load: tables, guests and orders per hour on the busiest night (31 Dec will be one).
- When does the manager dashboard go live (M3 date)?
- Book an Experience: which experiences, what a guest fills in, whether a deposit is taken, and who confirms? Agreed before M3 work on it starts.
- When does the lounge send the recipes (ingredients and measures for each tracked item)? Inventory needs them to work.

Risks

| Risk | Effect | Mitigation |
| --- | --- | --- |
| The MVP has one build week for about 65% of the work | Demo slips or looks rough | Scope locked on 7 Dec; whole team on the MVP; dummy data so nothing waits on content; anything unfinished moves to M2 without moving the date |
| Launch night is New Year's Eve | The first real night is one of the busiest | Staff trained 23 – 24 Dec; rehearsal 29 – 30 Dec; team on site; paper ordering kept as backup |
| Best sellers, Cocktail of the Month or photos late (due 21 and 29 Dec) | Placeholders on the menu at launch | Placeholders stay until the lounge chooses; items without a photo show a neutral placeholder |
| Inventory, reservations and membership have one week (M2 is due 22 Dec), and stock by ingredient needs every recipe | Some of it isn't ready for the contract presentation; stock is wrong for items with missing recipes | Reservations and membership first; items without a recipe aren't limited until theirs is entered; anything unfinished is ready before launch |
| Launch runs without the dashboard (M3 is after launch) | Menu, Cocktail of the Month and staff changes need our team | Our team makes content changes on request until M3 goes live |
| Paystack account not verified by 31 Dec | Kiosk can't take live payments at launch | Demo in test mode; pay at the bar until the account is live |
| Paystack or the internet down at the kiosk | Guests can't pay at the kiosk | Pay at the bar offered automatically; missed webhooks caught by status check |
| Guests unsure about scan-to-pay, or dislike the service charge | Slower checkout, or more pay-at-the-bar orders | Three-step instructions beside the QR; transfer option next to it; charge shown clearly before payment |
| Staff key the wrong amount into the POS (table bills) | Payments don't match bills | Amount shown large on the tablet; Paid needs the POS reference; end-of-day summary from M3 |
| Internet drops | Orders stall | PWA offline cache and queue, backup 4G router |
| Scope added mid-build | Dates slip | Change log; new items go to a later milestone |

## Decisions log

Decisions made after the PRD was first agreed. Where they differ from earlier text, the decision wins; the sections above already reflect them.

| Date | Decision | Where |
| --- | --- | --- |
| 8 Dec 2026 | M1 runs on the planned Supabase database with sample rows (is_sample), not local mock data; Paystack stays in test mode | Content in the MVP |
| 8 Dec | The kiosk is a 21.5" or 27" portrait touchscreen, not a small Android tablet: its own large layout, main actions in the lower two-thirds, tap targets of 72 px or more | Built as a PWA, K-01 |
| 8 Dec | Waiter and station screens are laid out for iPad Pro (11" and 13"); the table QR for phones 360–430 px wide | Built as a PWA |
| 8 Dec | Design: intuitive restaurant patterns; nothing from the lounge's current website | Look and feel |
| 9 Dec | Black and white lead, gold #c9a84c as the one accent colour | Look and feel |
| 9 Dec | Buttons are solid blocks, about 12 px corners, no outlines, no pills, no decorative icons; gold main action, soft gold tint for other choices, grey for utilities | Look and feel |
| 9 Dec | The kiosk page also fills a landscape window: two columns on the home screen, 3–4 menu columns, centred content elsewhere | Built as a PWA |
| During M1 | Kiosk payments are simulated (“Demo mode · no real payment”) until the Paystack test keys arrive | K-05 |
| 10 Dec | Table bills add a 10% service fee and 5% consumption tax on the subtotal, copied onto each tab when it opens; kiosk orders don't | Business rules: Payments; tabs |
| 10 Dec | Until the waiter confirms a table's first order, guests can't send more orders or pay (enforced on the server) | T-03, Business rules: Ordering |
| 10 Dec | A shared tab is “Table's bill”, a private tab “Your bill” | T-04, Business rules: Tabs |
| 10 Dec | “Start my own tab instead” asks for confirmation and explains that earlier items stay on the table's tab | T-11 |
| 10 Dec | Table QR page titles use Instrument Serif; back buttons are a left-arrow icon | Look and feel |
| 10 Dec | Create Your Drink uses a 2D glass per base (tumbler for whisky, coupe for tequila, tall glass otherwise); a 3D glass was tried and dropped | K-09, Look and feel |
| 10 Dec | Guests can remove their own items only while the table's first order waits for the waiter; after that only staff can, by a void (replaces “until the station marks it Preparing”) | T-05, Business rules: Ordering |
| 10 Dec | Paystack's fee is passed on as the kiosk service charge (open question closed) | Open questions |
| 10 Dec | Staff sign in by tapping their name, then a 4-digit PIN; waiter sessions last a 12-hour shift, station screens stay signed in for 30 days | Users and roles |
| 10 Dec | Station tickets: optional Start (shows Preparing), one tap Ready; timer amber at 8 minutes, red at 15 | B-03 |
| 10 Dec | The bar can also mark pay-at-the-bar orders paid on the POS | W-07 |
| 10 Dec | Once an order has gone to the bar or kitchen, staff take any item off only by a manager-approved void, even before the station starts it (the waiter's plain Remove is dropped) | W-08, Business rules: Ordering |
| 10 Dec | Unhandled waiter alerts chime again every 30 seconds | W-03, W-04 |
| 10 Dec | A guest's later order at a confirmed table alerts the waiter (New order) | W-02a |
| 10 Dec | The waiter marks food and drinks Served from the alert or from the table panel; both clear the ready alert, per station | W-03 |
| 10 Dec | A table bill is paid only once everything on it has been served; the first-order wait applies to the whole table, every tab | T-07, W-06, Business rules: Ordering |
| 10 Dec | After a payer pays, a split shows what's left shared among the payers still to pay, the same on the guest's phone and the waiter tablet | T-07, W-06 |
| 10 Dec | Each staff screen keeps its own sign-in, so signing in on one screen never signs out another on the same device | Users and roles |
| 10 Dec | Start on a station ticket alerts the table's waiter (“Being prepared”); new station tickets chime and show New until started; staff screens ask for a tap when sound is blocked | W-03a, B-03 |
| 13 Dec | Each staff screen and the kiosk installs as its own app. Taps made offline wait and resend on reconnect through Next's built-in offline retry (`useOffline`); the service worker cache and web push follow | Built as a PWA |
| 13 Dec | Kiosk and staff screens open only on lounge devices set up once with a setup code; a guest's phone reaches only its table. A service worker keeps each screen's last copy and resends taps made offline, even after a reload (not kiosk taps). Waiter alerts also arrive as web push notifications. The kiosk layout also fits a 13" iPad in portrait | Built as a PWA, Security, W-03 |
| 13 Dec | Kiosk checkout asks one thing at a time (phone, then name on a large on-screen keyboard, then seat); a returning guest skips the name. Pay at the bar is a clear button. The Celebr8Lyfe logo in each screen's header goes back to that screen's start | K-04, K-08 |
| 17 Dec | Table QR guest screens redesigned to the Figma, pixel for pixel at phone width: Call waiter in the header, a waiting page for the first order and a page for a turned-down order, an "Order confirmed" toast, a gold bill pill, Pay now. Tablet and desktop frames follow | T-01…T-08 |
| 17 Dec | At the table the phone number is optional; the name is still required. Without a number, the guest's session keeps them on their tab, and there are no rewards | T-02 |
| 17 Dec | Table QR tablet layout (834 px Figma frames) built; desktop frames not needed for now | T-01…T-08 |
| 17 Dec | The No. 8 Reserve logo replaces the Celebr8Lyfe text wordmark on every screen (a vector traced from the client's image until the original arrives) | K-01, T-01, W-01 |
| 17 Dec | The lounge's real menu (No. 8 Reserve, 124 items) replaces the sample menu, from `supabase/menu.sql`. Prices printed in thousands are converted; best sellers and the Cocktail of the Month are placeholders until the owner chooses | K-02, T-03, D-01 |
| 19 Dec | Scope agreed for the contract: inventory, reservations and real membership points are added (M3); WhatsApp messages, printing and table QR statistics are dropped; the admin adds and removes staff; M1 and the dashboard are ready on 22 Dec, staff training is 23 – 24 Dec, and handover is in the first month of the 4-month maintenance | Scope by milestone, I-01…I-04, R-01…R-05, D-07, D-08, D-10, L-03…L-05, Printing |
| 19 Dec | Waiters set each item's low-stock level; Create Your Drink bases are counted too. A table is Reserved from the moment it's booked and released 1 hour after the booked time if nobody arrives; its table QR says it's reserved. The dashboard drops the live floor view, table assignment and QR reissue | I-02…I-04, R-04, R-06, D-06, D-07 |
| 19 Dec | Milestones swapped: inventory, reservations and real membership points are M2, ready on 22 Dec with M1; the manager dashboard is M3, after launch. Until M3, our team adds staff and sets membership rules | Scope by milestone, Milestones and acceptance, all requirement IDs |
| 19 Dec | Back in scope: Book an Experience (M3, details to agree), table QR stats, live floor view and table assignment (dashboard, M3). Stock is counted by ingredient from each item's recipe. Reissuing table QR codes stays out | Out of scope, K-11, D-06, D-07, D-09, D-10, D-12, I-01…I-04 |
| 19 Dec | The phone number is optional at the kiosk too, as at the table: Skip on the phone step; a guest without one can't collect points. Create Your Drink leads the kiosk menu's category list, which now scrolls with the real menu | K-04 |
| 19 Dec | PRD frozen: further scope changes go through a change request (agreement clause 6.2) | Whole PRD |
| 19 Dec | Dates set in the agreement: the manager dashboard goes live on Thu 14 Jan 2027, two weeks after launch, and that day is Completion; maintenance runs 14 Jan – 14 May 2027. QR codes are never reissued, in the dashboard or on request | Milestones, Not included, tables |
| 20 Dec | New Figma screens built on the table QR: a Summary page before paying (one person pays it all, or split equally shown as Bill 1, Bill 2…, never by name; "Call waiter to pay"), "{Waiter} is bringing the POS" in the bill, a full-page receipt, the "has been called" toast, the invalid QR page, the new Create Your Drink page, and Coming soon on Book The Lounge and VIP Membership. The waiter tablet gets the Figma's "Who's serving?" sign-in, the name under the logo, and Tables, Stock and Unpaid Kiosk pages (header tabs in landscape, a side rail in portrait); alerts keep their tray. Design only: no change in scope | T-03, T-06…T-08, W-01, W-07, W-09, W-10 |
| 22 Dec | **Pending the client's written approval (change request, clause 6.2); not yet folded into the sections above.** Kiosk v2: checkout asks for the name only (no phone number, no seat) and every kiosk order is collected at the bar; bank transfer is the main way to pay, with Pay on your phone (QR) as the alternative and Pay at the bar behind a confirm; a transfer of the wrong amount shows "That transfer didn't match" and isn't applied; Paid shows the order number and "Collect it at the bar", with no points step for now; VIP Membership and Book an Experience say Coming soon and Store Services is gone from the home screen. The kiosk, waiter tablet and bar and kitchen screens take the v2 design (warm blacks, Plus Jakarta Sans, status pills; the bar and kitchen board in New / Started / Ready columns). On the table QR, an order tapped offline is still held and resent; "Your order wasn't sent", with the order kept and Try again, shows only if a send fails outright | K-01, K-04…K-06, K-08, K-10, K-11, T-03, W-01, W-03, B-01…B-03 |
