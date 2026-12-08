@AGENTS.md
@docs/AGENTS.md

# Decisions made after the PRD

These were agreed on 8 Dec 2026. Where they differ from `docs/PRD.md` or `docs/AGENTS.md`, this section wins.

## Data in M1

- M1 runs on the planned Supabase database, filled from `supabase/seed.sql` with dummy rows (`is_sample = true`). Don't use local mock fixtures or hard-coded arrays in components; screens read the same tables they will use at launch.
- Paystack stays in test mode.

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
  - Type: Geist Sans for everything, with tight tracking on large headings. Use Geist Mono or tabular figures for prices, order numbers and timers.
  - Shapes: modest corner radius, generous spacing, clear hierarchy, very little decoration. Photography carries the mood.
  - Buttons (agreed 9 Dec, second round): solid blocks, no outlines, no icons, `rounded-xl` (about 12px), never pills. The main action is filled gold with black text (`primary`), other choices that lead somewhere use the soft gold tint (`tint`), and utility controls (Back, steppers, keypad, seats) are neutral grey blocks (`secondary`). Choice menus are full-width `RowButton`s: large left-aligned label with a short hint below. On the kiosk home the four options stack vertically and share the space left on screen. Icons are only for state (a tick on a chosen option or a paid order), never decoration.
  - Everything must read in low light on touch screens.
