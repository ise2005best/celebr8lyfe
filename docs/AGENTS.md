# AGENTS.md — The Experience Hub (Celebr8Lyfe)

Guidance for coding agents working in this repo. The full product spec is the PRD (`docs/PRD.md`); this file is the short version an agent needs before writing code. When this file and the PRD disagree, the PRD wins. Ask before changing anything listed under "Invariants".

## What we're building

One ordering and service system for Celebr8Lyfe, a lounge in Lagos. A single Next.js PWA serves five screens:

| Screen | Route | Who | Milestone |
| --- | --- | --- | --- |
| Kiosk (express ordering at the entrance) | `/kiosk` | Guests | M1 |
| Table QR (guest's own phone) | `/t/[token]` | Guests | M1 |
| Waiter tablet | `/waiter` | Waiters, manager | M1 |
| Bar and kitchen screens | `/station/[bar or kitchen]` | Bar and kitchen staff | M1 |
| Manager dashboard | `/dashboard` | Manager (also admin) | M3 |

## Timeline and current focus

| Milestone | Dates | Scope |
| --- | --- | --- |
| M1 · MVP | 7 – 13 Dec 2026, stakeholder demo Mon 14 Dec | Kiosk, table QR, waiter, stations. Runs on dummy data; Paystack in test mode |
| Restaurant launch | Thu 31 Dec 2026 | M1 screens with real content, Paystack live |
| M2 · Inventory, reservations, membership | 15 – 22 Dec 2026, with M1 (staff training 23 – 24 Dec) | Stock by ingredient from each item's recipe, with low-stock alerts and sold out; a reservations screen and Reserved table status; real membership points from launch. Our team adds staff, enters recipes and sets membership rules until M3 |
| M3 · Manager dashboard | Live Thu 14 Jan 2027, two weeks after launch (Completion) | Menu, Cocktail of the Month, Create Your Drink options, live floor view, voids, staff and table assignment, recipes and ingredients, membership rules, daily sales and payments summary, table QR stats; Book an Experience once its details are agreed. No QR reissue. Then 4 months of maintenance, with handover in the first |

**Current focus: M2, due Tue 22 Dec with M1.** M1 was demonstrated on 14 Dec. Don't start M3 (the dashboard) unless asked. If something in M2 won't make it by 22 Dec, flag it; it must still be ready before the 31 Dec launch.

## Stack

| Layer | Choice |
| --- | --- |
| App | Next.js (App Router), TypeScript in strict mode, one codebase |
| PWA | Serwist service worker: installable, offline cache, queued actions, web push for waiter alerts |
| Server logic | Server actions and route handlers. There is no separate backend service |
| Hosting | Vercel Pro |
| Database | Supabase Postgres with row-level security on every table |
| Live updates | Supabase Realtime (not WebSockets in Next.js) on orders, order lines, payments, alerts and tabs |
| Auth | Supabase Auth: staff PIN on shared tablets, email login with a second factor for managers |
| Payments | Paystack (kiosk only): hosted checkout link shown as a QR, plus Pay with Transfer one-time accounts, confirmed by webhook |
| Images | Cloudinary; store the `public_id`, build sized URLs per screen |
| Monitoring | Sentry |

## Suggested layout

Adjust if the repo differs; keep the boundaries.

```
app/
  kiosk/                    # M1
  t/[token]/                # M1, table QR
  waiter/                   # M1
  station/[station]/        # M1
  dashboard/                # M3
  api/
    paystack/webhook/       # signed webhook, idempotent
lib/
  supabase/                 # server and browser clients; service role is server only
  paystack/                 # create transaction, Pay with Transfer charge, verify, fee calc
  money.ts                  # kobo helpers and formatting
  realtime/                 # subscription hooks with re-subscribe on reconnect
supabase/
  migrations/               # schema source of truth
  seed.sql                  # dummy data, every row is_sample = true
  menu.sql                  # the real menu (is_sample = false), replaces the sample menu
  sample-stock.sql          # sample ingredients for the Stock page (is_sample = true), after menu.sql
docs/PRD.md
```

## Invariants (don't break these)

### Money

- Store all money as **integer kobo** (`*_kobo`). Never use floats. Format ₦ only at the edge.
- Order lines and payments **copy names and prices at ordering time**. Later menu edits never change past bills.

### Ordering

- **Kiosk orders: paid first, then made.** A kiosk order reaches stations only when its payment is `paid`, except a pay-at-the-bar order (`pay_at_bar = true`), which goes to the bar marked Unpaid.
- **Table orders: made first, paid later.** A table's **first** order waits for waiter confirmation (`awaiting_confirmation`). Later orders on that table go straight to stations.
- Lines route by station: drinks to the bar, food to the kitchen. The station comes from `menu_sections.default_station` unless `menu_items.station` overrides it. An order with both kinds is split by line.
- A guest can remove their own line only while the table's first order is `awaiting_confirmation`. Once an order is sent, only a void approved by a manager removes it, for staff too, even before the station starts it (agreed 10 Dec).
- Create Your Drink blocked pairs (`drink_option_rules`) are enforced both ways, and **re-checked on the server when the order is sent**.

### Tabs

- One open **shared** tab per table (partial unique index), plus any number of private tabs.
- Guests see only their own tab. Waiters and the manager see all tabs.
- Every order line records the guest who placed it (`placed_by_guest_id`).
- A table closes, and returns to `free`, only when every tab on it has a zero balance.

### Payments

- **Kiosk:** one Paystack payment per kiosk order. The QR (hosted checkout) and the one-time transfer account belong to the same payment, and whichever completes first marks it paid.
- Kiosk payments add a **service charge** (`service_charge_kobo`) that covers Paystack's fee, calculated with Paystack's fee formula so the lounge receives the full order amount. Show it before payment and on the receipt. Pay-at-the-bar and table payments have no service charge; table bills add a 10% service fee and 5% consumption tax instead (see the PRD's Payments rules).
- **Webhook:** verify `x-paystack-signature`, an HMAC-SHA512 of the raw body signed with the secret key. Log each event to `payment_events` with a unique `provider_event_key`, and process it **at most once**. If a webhook is missed, recover by verifying the transaction by reference.
- **Table bills and pay-at-the-bar orders:** there is no POS integration. Staff key the amount into the lounge's POS, then tap Paid and enter the POS reference (`channel = 'pos'`, `confirmed_by_staff_id` set).
- **Card details never touch our system.** No cash in the system.
- Membership points (M2, from launch) go to the payer, on payment, on the amount paid excluding the service charge.

### Voids

- A waiter requests a void with a reason. The item stays on the bill until a manager approves it, by manager PIN on the tablet in M1 or from the dashboard in M3. Every void is written to `audit_log`.

### Guests and privacy

- A guest enters a **name (free text, not unique) and, optionally, a phone number** (E.164, unique), at the table and the kiosk (19 Dec). The phone number, when given, is the guest's identity; a guest without one can't collect points. If a returning phone number gives a new name, the latest name replaces the old one.
- Collect nothing else. The system sends guests no messages (WhatsApp was dropped on 19 Dec). A phone number alone is not consent.
- Receipts appear on screen only: no printing (dropped 19 Dec). **Never send receipts on WhatsApp.**

### Table QR

- QR codes link to `/t/{qr_token}`, a random unique token. **Never put the table number in the link.** Tokens are never reissued (19 Dec): each table keeps its sticker.
- Every QR page open writes a row to `qr_scans`, with an anonymous `device_id` stored in the browser. These rows feed the table QR stats (D-09, M3).

### Content and dummy data

- Seed data sets `is_sample = true` on every row. All sample rows are deleted before the 31 Dec launch.
- After launch, an item with missing content is hidden, never shown as a sample.
- Membership shows dummy data at the demo, then real points from launch (M2).
- What the sample rows contain (staff PINs, tables and QR links, menu, guests, demo floor) is listed in `docs/SAMPLE-DATA.md`. Update it when you change `supabase/seed.sql`, `supabase/menu.sql` or `supabase/demo-floor.sql`.

## Data model

Source of truth: `supabase/migrations`. Full column lists and notes are in the PRD. Conventions:
- `id uuid primary key default gen_random_uuid()`;
- `timestamptz` for timestamps, with `created_at default now()`;
- RLS on every table.

Tables:
- **M1:** `staff`, `tables`, `qr_scans`, `guests`, `tabs`, `tab_guests`, `menu_sections`, `menu_items`, `drink_options`, `drink_option_rules`, `featured_drinks`, `orders`, `order_lines`, `order_line_options`, `voids`, `payments`, `payment_events`, `alerts`, `audit_log`, `members` (dummy until M3).
- **M2:** `points_ledger`, `ingredients`, `recipe_lines`, `stock_movements`, `reservations`. Store Services has no table.

Key constraints:
- `payments`: exactly one of `tab_id` or `order_id` (check constraint); `reference` is unique.
- `order_line_options`: primary key is (`order_line_id`, `drink_option_id`), so each option appears once per drink.
- `voids.order_line_id` is unique.
- A Create Your Drink line has `menu_item_id = null`. Its choices are in `order_line_options`.

Enums:

| Enum | Values |
| --- | --- |
| `staff_role` | waiter, bar, kitchen, manager |
| `table_status` | free, open, bill_requested |
| `tab_type` / `tab_status` | shared, private / open, closed |
| `station` | bar, kitchen |
| `order_channel` | kiosk, table, waiter |
| `order_status` | awaiting_payment, awaiting_confirmation, sent, completed, rejected, cancelled |
| `line_status` | sent, preparing, ready, served, collected, removed, voided |
| `payment_channel` / `payment_method` / `payment_status` | paystack, pos / card, transfer, ussd / awaiting, paid, failed, cancelled |
| `void_status` | pending, approved, declined |
| `alert_type` | confirm_order, ready, help, bill_request, unpaid_kiosk, void_request |
| `drink_option_type` | base, flavour, add_on |

## Security

- The Supabase **service role key and the Paystack secret key are server only.** Never import them into client components or `NEXT_PUBLIC_*` variables.
- Check the staff role in every server action, and rely on RLS as well (defence in depth).
- Validate every server action input (use zod or a similar library).
- Guests act only on their own tab and table, resolved from the QR token and their session, never from IDs sent by the client.

Expected environment variables (names indicative):
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `PAYSTACK_SECRET_KEY`, `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- `SENTRY_DSN`

## Realtime and PWA behaviour

- Live updates must reach other screens within **2 s**. Menu changes must show within **5 s**.
- Each subscription re-subscribes and refetches after a reconnect. Never trust stale local state over the server.
- The service worker caches the app shell, the menu and images. Actions taken offline (orders, Ready taps, payment confirmations) queue for at least 60 s and resend on reconnect. Screens show a clear reconnecting state, never a blank screen.
- Kiosk: the home screen resets after 60 s idle, but the payment screen holds for 5 min, then asks "Still paying?". A Paystack transfer account expires after 30 min.
- Waiter alerts use sound, vibration and web push, and stay until acknowledged.

## UI rules

- Black and gold, high contrast, readable in low light. Tap targets at least 44 px.
- Kiosk home: no attract screen; a Cocktail of the Month card plus four buttons (Order Now, Create Your Drink, Book an Experience, Store Services).
- Table QR: a floating live-bill button at the bottom right of every page.
- Station screens show items, notes and Create Your Drink selections. **No recipes.** Recipes exist only to count stock (M2).
- Display times in Africa/Lagos. `order_number` is a daily sequence shown to guests (for example #24).

## Out of scope (don't build)

- Cash handling.
- POS integration.
- Card entry inside our app.
- Receipts on WhatsApp, and WhatsApp messages of any kind.
- Printing receipts or tickets.
- Store Services: "Coming soon" only.
- Reissuing table QR codes, in the dashboard or on request.
- A native or app-store app.
- The "Discover Your Drink" quiz.
- Recipes on station screens.
- A guest spend check.

## Working agreements

- Reference requirement IDs from the PRD in commits and PR titles (K-05, T-07, W-06, B-03, D-09 and so on).
- Every schema change goes in a new migration. Never edit an applied migration.
- Add tests for:
  - payment status transitions;
  - the service charge calculation;
  - equal splits (kobo rounding: the remainder goes to Bill 1, the guest who asked to split; agreed 20 Dec);
  - Create Your Drink rules;
  - webhook idempotency.
- Keep seed data realistic but clearly fake, with every row set to `is_sample = true`.
- When unsure about a business rule, check the PRD's Business rules section, then ask. Don't guess on money, payments or privacy.
