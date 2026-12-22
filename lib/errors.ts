// Friendly copy for error codes raised by the Postgres functions and server actions.

const MESSAGES: Record<string, string> = {
  empty_order: "Your order is empty.",
  sold_out: "Sorry, something in your order just sold out. It's marked on the menu now: please change your order.",
  table_reserved: "This table is reserved. Your waiter will seat the party when they arrive.",
  reservation_clash: "That table is already booked within 2 hours of that time. Pick another table or time.",
  reservation_in_past: "That time has already passed. Pick a later time.",
  reservation_too_early: "Too early to seat this booking: it can be seated from 2 hours before its time.",
  reservation_not_booked: "This booking was already seated, cancelled or released.",
  reservation_not_found: "That booking is no longer there. Refresh and try again.",
  table_not_free: "The table still has the guests before. Close it when they've left, then seat the party.",
  item_unavailable: "Sorry, one of those items just sold out. Please check your order.",
  option_unavailable: "One of your drink choices just ran out. Please pick another.",
  blocked_combination: "Those two don't mix. Please change your drink.",
  custom_drink_needs_one_base: "Pick one base for your drink.",
  tab_not_open: "This tab is closed. Please scan the table code again.",
  guest_not_on_tab: "Please join the table tab first.",
  not_on_tab: "Please join the table tab first.",
  device_not_set_up: "This device isn't set up for the lounge. Set it up at /setup with the manager's setup code.",
  items_not_served: "Everything on the bill needs to be served before it can be paid.",
  line_needs_void: "This item has gone to the bar or kitchen. Request a void: a manager approves it.",
  line_already_started: "The bar or kitchen has already started this. Ask your waiter to remove it.",
  line_already_sent: "This has gone to the bar or kitchen. Ask your waiter to remove it.",
  line_not_yours: "You can only remove items you ordered.",
  order_awaiting_confirmation: "Your waiter is confirming your first order. You can pay once it's confirmed.",
  nothing_to_pay: "There's nothing to pay yet.",
  private_tab_no_split: "A private tab is paid by its owner.",
  staff_not_allowed: "You don't have permission to do that.",
  not_signed_in: "Please sign in again.",
  wrong_pin: "That PIN didn't match. Try again.",
  wrong_station: "That item belongs to the other station.",
  amount_exceeds_balance: "That's more than the balance on this tab.",
  amount_must_equal_order_total: "Enter the full order amount.",
  pos_reference_required: "Enter the POS reference from the receipt.",
  duplicate_pos_reference: "That POS reference is already on this bill. Each payment has its own slip: enter this one's reference.",
  table_has_balance: "This table still has an unpaid balance.",
  void_already_requested: "A void is already waiting for the manager.",
  void_not_pending: "That void was already decided.",
  order_not_awaiting_confirmation: "That order was already handled.",
  order_not_awaiting_payment: "This order can no longer be paid here.",
  payment_unavailable: "Card and transfer payments aren't available right now.",
  invalid_input: "Please check the details and try again.",
  first_order_pending: "Your waiter is confirming the table's first order. You can send more as soon as it's confirmed.",
  invalid_phone: "Enter a Nigerian mobile number, like 0803 123 4567.",
  phone_required: "Please add your phone number to continue.",
  table_not_found: "This table code isn't active. Please ask a member of our team.",
  ingredient_not_found: "That ingredient is no longer on the stock list. Refresh and try again.",
};

export function friendlyError(code: string | undefined): string {
  return (code && MESSAGES[code]) || "Something went wrong. Please try again.";
}

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; code: string; message: string };

/** Wraps a server action body so errors come back as data the screen can show, never as a crash. */
export async function attempt<T>(run: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (err) {
    const code = (err as { code?: string }).code ?? "unknown_error";
    if (code === "unknown_error") console.error(err);
    return { ok: false, code, message: friendlyError(code) };
  }
}
