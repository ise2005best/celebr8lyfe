import { expect, test, type Page } from "@playwright/test";
import { formatNaira, kioskServiceCharge } from "../lib/money";
import { finishTestKioskOrders, markNamedTestGuestsSample } from "./db";
import { fillKioskName, kioskCheckout } from "./kiosk-helpers";

// Kiosk v2 (22 Dec): name-only checkout, every order collected at the bar, bank transfer first with the QR as the
// alternative, and pay at the bar behind a confirm. Tests tagged @both-sizes also run at 1440×2560 and on the
// 13" iPad; the rest at 1080×1920. Payments use the built-in simulator (Paystack test keys aren't set yet).

// Name-only guests have no phone to find them by: they're cleaned up by name.
const NAMES = { transfer: "Kiosk Tester Transfer", phone: "Kiosk Tester Phone", wrong: "Kiosk Tester Wrong", bar: "Kiosk Tester Bar", hold: "Kiosk Tester Hold" };

test.afterAll(async () => {
  await finishTestKioskOrders([], Object.values(NAMES));
  await markNamedTestGuestsSample(Object.values(NAMES));
});

async function orderOne(page: Page, item = "Jungle Bird") {
  await page.goto("/kiosk");
  await page.getByRole("button", { name: /Order Now/ }).click();
  await page.getByRole("button", { name: `Add ${item}`, exact: true }).click();
}

test("K-01 home: Cocktail of the Month and four options in reach, no attract screen @both-sizes", async ({ page }) => {
  await page.goto("/kiosk");
  await expect(page.getByText(/Cocktail of the Month/)).toBeVisible();
  await expect(page.getByText("Order and pay here, then collect at the bar.")).toBeVisible();
  for (const label of ["Order Now", "Create Your Drink", "Book an Experience", "VIP Membership"]) {
    await expect(page.getByRole("button", { name: new RegExp(label) })).toBeVisible();
  }
  await expect(page.getByRole("button", { name: /Store Services/ })).toHaveCount(0);
  await expect(page.getByText("Coming soon")).toHaveCount(2);
  // Main actions sit in the lower part of the screen (arm's reach), at least 72 px tall.
  const box = await page.getByRole("button", { name: /Order Now/ }).boundingBox();
  const viewport = page.viewportSize()!;
  expect(box!.y).toBeGreaterThan(viewport.height / 3);
  expect(box!.height).toBeGreaterThanOrEqual(72);
});

test("K-10 / K-11 VIP Membership and Book an Experience say Coming soon", async ({ page }) => {
  await page.goto("/kiosk");
  await page.getByRole("button", { name: /VIP Membership/ }).click();
  await expect(page.getByRole("heading", { name: "VIP Membership" })).toBeVisible();
  await expect(page.getByText("Coming soon")).toBeVisible();
  await expect(page.getByText(/Classic, Gold and Black/)).toBeVisible();
  await expect(page.getByText(/phone number/)).toHaveCount(0); // no points step at the kiosk for now (22 Dec)
  await page.getByRole("button", { name: "Back to start" }).click();
  await page.getByRole("button", { name: /Book an Experience/ }).click();
  await expect(page.getByRole("heading", { name: "Book an Experience" })).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("button", { name: /Order Now/ })).toBeVisible();
});

test("K-02…K-07 full order paid by bank transfer: menu, drink page, Create Your Drink, name-only checkout, receipt @both-sizes", async ({ page }) => {
  await page.goto("/kiosk");
  await page.getByRole("button", { name: /Order Now/ }).click();

  // K-02 best sellers first, one-tap add; an item in the order shows a stepper instead of Add
  await expect(page.getByRole("heading", { name: "Best sellers" })).toBeVisible();
  await page.getByRole("button", { name: "Add Negroni" }).click();
  await page.getByRole("button", { name: "Add Jungle Bird" }).click();
  await expect(page.getByRole("group", { name: "Negroni quantity" })).toBeVisible();

  // K-03 drink page: a full page with the description; Add at the bottom, then back to the menu
  await page.getByRole("button", { name: "About Old Fashioned" }).first().click();
  await expect(page.getByRole("heading", { name: "Old Fashioned" })).toBeVisible();
  await expect(page.getByText("Whiskey, brown sugar, aromatic bitters", { exact: false }).last()).toBeVisible();
  await page.getByRole("button", { name: /^Add to order · ₦20,000/ }).click();
  await expect(page.getByRole("heading", { name: "Menu" })).toBeVisible();

  // K-09 Create Your Drink with a running total
  await page.getByRole("button", { name: "Create Your Drink" }).first().click();
  await page.getByRole("button", { name: /Vodka/ }).click();
  await page.getByRole("button", { name: "Next: Flavours" }).click();
  await page.getByRole("button", { name: /Passion fruit/ }).click();
  await page.getByRole("button", { name: /^Lime/ }).click();
  await page.getByRole("button", { name: "Next: Extras" }).click();
  await page.getByRole("button", { name: /Fresh mint/ }).click();
  await expect(page.getByText("₦4,300").first()).toBeVisible();
  await page.getByRole("button", { name: "Add to order", exact: true }).click();

  // The order bar shows the count and total
  const subtotal = 20_000_00 + 23_000_00 + 20_000_00 + 4_300_00;
  await expect(page.getByText("4 items")).toBeVisible();
  await expect(page.getByText(formatNaira(subtotal)).last()).toBeVisible();

  // K-04 checkout asks the name only: no phone number, no seat
  await page.getByRole("button", { name: "Checkout", exact: true }).click();
  await expect(page.getByRole("heading", { name: "What's your name?" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Your order" })).toContainText("Old Fashioned x1");
  await expect(page.locator('input[type="tel"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "At the bar" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Continue to payment" })).toBeDisabled();
  await fillKioskName(page, NAMES.transfer);
  await page.getByRole("button", { name: "Continue to payment" }).click();

  // K-05 bank transfer first: the exact total with the service charge, a one-time account and its countdown
  const charge = kioskServiceCharge(subtotal);
  await expect(page.getByRole("heading", { name: "Pay for your order" })).toBeVisible();
  await expect(page.getByText(`Includes ${formatNaira(charge)} service charge`, { exact: false })).toBeVisible();
  await expect(page.getByText(formatNaira(subtotal + charge)).first()).toBeVisible();
  await expect(page.getByText("Transfer exactly", { exact: false })).toBeVisible();
  await expect(page.getByText(/This account closes in/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Pay on your phone instead" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pay at the bar" })).toBeVisible();

  // K-06 paid: order number, collect at the bar, receipt with the service charge
  await page.getByRole("button", { name: "Simulate transfer" }).click();
  await expect(page.getByRole("heading", { name: `Paid. Thank you, ${NAMES.transfer}` })).toBeVisible();
  await expect(page.getByText("Your order number")).toBeVisible();
  await expect(page.getByText("Collect it at the bar. We'll call your name.")).toBeVisible();
  await expect(page.getByText("Service charge")).toBeVisible();
  await expect(page.getByText(formatNaira(subtotal + charge)).last()).toBeVisible();
  await expect(page.getByText(/Bank transfer/)).toBeVisible();
  await expect(page.getByText("This receipt is on your phone too.")).toHaveCount(0); // only after paying on the phone
});

test("K-05 pay on your phone instead: the QR, paid by card, receipt on the phone too @both-sizes", async ({ page }) => {
  await orderOne(page);
  await kioskCheckout(page, NAMES.phone);
  await page.getByRole("button", { name: "Pay on your phone instead" }).click();
  await expect(page.getByText("Scan with your phone camera")).toBeVisible();
  await expect(page.getByRole("img", { name: "Scan to pay" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Back to bank transfer" })).toBeVisible();
  await page.getByRole("button", { name: "Simulate card payment" }).click();
  await expect(page.getByText("Your order number")).toBeVisible();
  await expect(page.getByText("This receipt is on your phone too.")).toBeVisible();
});

test("K-05 a transfer of the wrong amount isn't applied: the screen says so, and the right amount still pays", async ({ page }) => {
  await orderOne(page);
  await kioskCheckout(page, NAMES.wrong);
  const total = 23_000_00 + kioskServiceCharge(23_000_00);
  await page.getByRole("button", { name: "Simulate wrong amount" }).click(); // ₦500 short
  await expect(page.getByRole("heading", { name: "That transfer didn't match" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(`We received ${formatNaira(total - 500_00)}`)).toBeVisible();
  await expect(page.getByText(`You needed to send exactly ${formatNaira(total)}`)).toBeVisible();
  await expect(page.getByText(/nothing has gone to the bar/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel order" })).toBeVisible();
  await page.getByRole("button", { name: "Simulate transfer" }).click();
  await expect(page.getByText("Your order number")).toBeVisible();
});

test("K-08 pay at the bar asks first: no service charge, sent to the bar as unpaid", async ({ page }) => {
  await orderOne(page, "Negroni");
  await kioskCheckout(page, NAMES.bar);
  await page.getByRole("button", { name: "Pay at the bar" }).click();
  const dialog = page.getByRole("dialog", { name: "Pay at the bar?" });
  await expect(dialog.getByText("No service charge", { exact: false })).toBeVisible();
  await expect(dialog.getByText("₦20,000")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Pay at the bar" }).click();
  await dialog.getByRole("button", { name: "Send to the bar" }).click();
  await expect(page.getByRole("heading", { name: `Sent to the bar, ${NAMES.bar}` })).toBeVisible();
  await expect(page.getByText("Your order number")).toBeVisible();
  await expect(page.getByText(/pay ₦20,000 on the card machine/)).toBeVisible();
  await expect(page.getByText("To pay at the bar")).toBeVisible();
  await expect(page.getByText("Service charge")).toHaveCount(0);
});

test("K-09 Create Your Drink blocks combinations that don't mix", async ({ page }) => {
  await page.goto("/kiosk");
  await page.getByRole("button", { name: /Create Your Drink/ }).click();
  await page.getByRole("button", { name: /Vodka/ }).click();
  await page.getByRole("button", { name: "Next: Flavours" }).click();
  await page.getByRole("button", { name: /^Lime/ }).click();
  const cream = page.getByRole("button", { name: /Cream/ });
  await expect(cream).toBeDisabled();
  await expect(cream).toContainText("Doesn't go with Lime");
});

test("Start over empties the order", async ({ page }) => {
  await orderOne(page);
  await expect(page.getByText("1 item")).toBeVisible();
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(page.getByRole("button", { name: /Order Now/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Checkout", exact: true })).toHaveCount(0);
  await expect(page.getByText("Card or transfer · no cash")).toBeVisible();
});

test("Idle: asks 'Still there?' after 45 s and resets to home at 60 s", async ({ page }) => {
  await page.clock.install();
  await orderOne(page);
  await page.clock.fastForward("00:47");
  await expect(page.getByRole("dialog", { name: "Still there?" })).toBeVisible();
  await expect(page.getByText(/Your order clears in \d+ seconds/)).toBeVisible();
  await page.clock.fastForward("00:15");
  await expect(page.getByText("Still there?")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Order Now/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Checkout", exact: true })).toHaveCount(0);
});

test("K-07 payment screen holds 5 minutes, then asks 'Still paying?'; Back cancels and keeps the order", async ({ page }) => {
  await page.clock.install();
  await orderOne(page);
  await kioskCheckout(page, NAMES.hold);
  await expect(page.getByRole("heading", { name: "Pay for your order" })).toBeVisible();
  await page.clock.fastForward("01:00");
  await expect(page.getByText("Still there?")).toHaveCount(0); // the idle reset never interrupts a payment
  await page.clock.fastForward("04:05");
  const dialog = page.getByRole("dialog", { name: "Still paying?" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/cancelled in 0:\d\d/)).toBeVisible();
  await dialog.getByRole("button", { name: "I'm still paying" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("heading", { name: "What's your name?" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Your order" })).toContainText("Jungle Bird x1");
});
