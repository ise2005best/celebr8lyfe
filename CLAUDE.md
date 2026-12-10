@AGENTS.md
@docs/AGENTS.md

# Decisions made after the PRD

These were agreed on 8 Dec 2026. Where they differ from `docs/PRD.md` or `docs/AGENTS.md`, this section wins.

## Data in M1

- M1 runs on the planned Supabase database, filled from `supabase/seed.sql` with dummy rows (`is_sample = true`). Don't use local mock fixtures or hard-coded arrays in components; screens read the same tables they will use at launch.
- Paystack stays in test mode.

## Money on table bills (agreed 10 Dec)

- Table bills (table QR and waiter tabs) add a **10% service fee** and **5% Lagos consumption tax**, both on the subtotal, rounded half up to the kobo. Bill breakdown: Subtotal, Service fee, Consumption tax, Total.
- The rates are copied onto each tab when it opens (`tabs.service_fee_bps`, `tabs.consumption_tax_bps`), so later changes never alter an open or past bill. `tab_total` includes them, so splits, the POS payment cap and closing a table do too.
- Kiosk orders don't get these. They keep only the Paystack-fee service charge.

## Table ordering rules (agreed 10 Dec)

- Until the waiter confirms a table's first order, nobody at the table can send more orders or pay, whichever tab they are on. Enforced in `place_order` and `guest_request_bill` with the table row locked, not just on screen (migration `20261210000600`).
- A table bill is paid only once everything on it has been served: the guest's Ready to pay and the waiter's Take payment stay locked until then, and the database refuses a bill request or POS payment while any item is sent, preparing or ready (`items_not_served`).
- A split bill shows the same shares on the guest's phone and the waiter tablet: what's left, shared among the payers who haven't paid yet (`remainingShares` in `lib/money.ts`).
- A shared tab is labelled "Table's bill"; a private tab is "Your bill".
- "Start my own tab instead" asks for confirmation first: new orders go on the guest's own bill, and what's already ordered stays on the table's tab.
- A guest can remove their own item only while the table's first order is waiting for the waiter. Once an order has gone to the bar or kitchen, Remove is hidden and only staff can take an item off (a void). This replaces "until the station marks it preparing" (`guest_remove_line`, migration `20261210000200`).
- Staff follow the same line: once an order has gone to the bar or kitchen, taking any item off is a manager-approved void, even if the station hasn't started it. The waiter tablet has no plain Remove (`staff_remove_line`, migration `20261210000300`).
- Waiter alerts chime when they arrive and again every 30 seconds while any are unhandled.
- When the bar or kitchen taps Start on a table's ticket, the table's waiter gets a "Being prepared" alert naming what was started. It chimes once, without the 30-second reminder, and clears itself at Ready (or Served), or with Got it. Kiosk orders raise none (migration `20261210000700`).
- New tickets on the bar and kitchen screens chime (three rising notes) and are marked **New** with a gold outline until someone taps Start or Ready.
- Browsers block sound until the screen is tapped. Staff screens that open already signed in show a gold "Sound is off" bar until someone taps it.
- Each staff screen (waiter, bar, kitchen) keeps its own sign-in cookie, so signing in or out on one never affects another in the same browser.

## Devices and layouts

| Screen | Device | Design viewport (CSS px) |
| --- | --- | --- |
| Table QR `/t/[token]` | Guest phone | 360–430 wide; design at 390 × 844 |
| Waiter `/waiter` | iPad Pro | 834 × 1194 (11") and 1024 × 1366 (12.9"/13"), both orientations |
| Stations `/station/[station]` | iPad Pro layout | Same as waiter, mainly landscape |
| Kiosk `/kiosk` | 21.5" or 27" portrait touchscreen, a tablet-like device | 1080 × 1920 and 1440 × 2560 |

- The kiosk is a large portrait touchscreen, not the small Android tablet the PRD assumed. Give it its own large-format layout, not a stretched tablet one. Guests stand at arm's length, so keep the main actions in the lower two-thirds of the screen and make tap targets well above 44 px (aim for 72 px or more).
- The kiosk page also fills a landscape window (laptops, demos): two columns on the home screen, a 3–4 column menu, and centred content elsewhere. The portrait layout is still the main target.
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
  - Create Your Drink uses the 2D SVG glass (`components/ordering/glass.tsx`): a glass per base (tall, tumbler for whisky, coupe for tequila), blended colour bands, liquid surface, ice, bubbles. A three.js 3D glass was tried on 10 Dec and the owner preferred the 2D one; don't reintroduce 3D unless asked.
  - Shapes: modest corner radius, generous spacing, clear hierarchy, very little decoration. Photography carries the mood.
  - Buttons (agreed 9 Dec, second round): solid blocks, no outlines, no icons, `rounded-xl` (about 12px), never pills. The main action is filled gold with black text (`primary`), other choices that lead somewhere use the soft gold tint (`tint`), and utility controls (Back, steppers, keypad, seats) are neutral grey blocks (`secondary`). Choice menus are full-width `RowButton`s: large left-aligned label with a short hint below. On the kiosk home the four options stack vertically and share the space left on screen. Icons are only for state (a tick on a chosen option or a paid order), never decoration.
  - Everything must read in low light on touch screens.
