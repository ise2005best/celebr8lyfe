import { expect, test, type Page } from "@playwright/test";
import { formatNaira, kioskServiceCharge } from "../lib/money";
import { finishTestKioskOrders, guestPhoneOptional, markNamedTestGuestsSample, markTestGuestsSample } from "./db";
import { fillKioskName } from "./kiosk-helpers";

// Kiosk (K-01…K-13). Tests tagged @both-sizes also run at 1440×2560; the rest at 1080×1920.
// Payments use the built-in simulator (Paystack test keys aren't set yet).

const TESTER = { digits: "08000000901", e164: "+2348000000901", name: "Tester One" };
const NAME_ONLY = "Kiosk Tester Two";

async function typePhone(page: Page, digits: string) {
  for (const d of digits) await page.getByRole("button", { name: d, exact: true }).click();
}

async function checkout(page: Page, name: string, digits: string, seat: "At the bar" | string) {
  await page.getByRole("button", { name: /Review order/ }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await typePhone(page, digits);
  await fillKioskName(page, name);
  await page.getByRole("button", { name: seat, exact: true }).click();
}

test.afterAll(async () => {
  await markTestGuestsSample([TESTER.e164]);
  await finishTestKioskOrders([TESTER.e164], [NAME_ONLY]);
  await markNamedTestGuestsSample([NAME_ONLY]);
});

test("K-01 home: Cocktail of the Month and four options, no attract screen @both-sizes", async ({ page }) => {
  await page.goto("/kiosk");
  await expect(page.getByText(/Cocktail of the Month/)).toBeVisible();
  for (const label of ["Order Now", "Create Your Drink", "Book an Experience", "Store Services"]) {
    await expect(page.getByRole("button", { name: new RegExp(label) })).toBeVisible();
  }
  // Main actions sit in the lower part of the screen (arm's reach).
  const box = await page.getByRole("button", { name: /Order Now/ }).boundingBox();
  const viewport = page.viewportSize()!;
  expect(box!.y).toBeGreaterThan(viewport.height / 3);
  expect(box!.height).toBeGreaterThanOrEqual(72);
});

test("K-11 Book an Experience and Store Services show Coming soon", async ({ page }) => {
  await page.goto("/kiosk");
  await page.getByRole("button", { name: /Book an Experience/ }).click();
  await expect(page.getByText("Coming soon").first()).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).first().click();
  await page.getByRole("button", { name: /Store Services/ }).click();
  await expect(page.getByRole("heading", { name: "Store Services" })).toBeVisible();
});

test("K-02…K-07 full order paid by card: menu, drink page, Create Your Drink, checkout, service charge, receipt @both-sizes", async ({ page }) => {
  await page.goto("/kiosk");
  await page.getByRole("button", { name: /Order Now/ }).click();

  // K-02 best sellers first, one-tap add from the menu
  await expect(page.getByRole("heading", { name: "Best sellers" })).toBeVisible();
  await page.getByRole("button", { name: "Add Negroni" }).click();
  await page.getByRole("button", { name: "Add Jungle Bird" }).click();

  // K-03 drink page: the menu's description, then add
  await page.getByRole("button", { name: /Old Fashioned/ }).first().click();
  await expect(page.getByText("Whiskey, brown sugar, aromatic bitters", { exact: false }).last()).toBeVisible();
  await page.getByRole("button", { name: /^Add · / }).click();

  // K-09 Create Your Drink with a running total
  await page.getByRole("button", { name: /Create Your Drink/ }).first().click();
  await page.getByRole("button", { name: /Vodka/ }).click();
  await page.getByRole("button", { name: "Next: Flavours" }).click();
  await page.getByRole("button", { name: /Passion fruit/ }).click();
  await page.getByRole("button", { name: /^Lime/ }).click();
  await page.getByRole("button", { name: "Next: Extras" }).click();
  await page.getByRole("button", { name: /Fresh mint/ }).click();
  await expect(page.getByText("₦4,300").first()).toBeVisible();
  await page.getByRole("button", { name: /Add to order · / }).click();

  // Cart bar shows the count and total
  const subtotal = 20_000_00 + 23_000_00 + 20_000_00 + 4_300_00;
  await expect(page.getByRole("button", { name: /Review order/ })).toContainText(formatNaira(subtotal));

  // K-04 quick checkout
  await checkout(page, TESTER.name, TESTER.digits, "At the bar");
  await page.getByRole("button", { name: /Continue to payment/ }).click();

  // K-05 payment screen: service charge shown before paying, QR and transfer side by side
  const charge = kioskServiceCharge(subtotal);
  await expect(page.getByText("Pay to send your order")).toBeVisible();
  await expect(page.getByText(formatNaira(charge)).first()).toBeVisible();
  await expect(page.getByText(formatNaira(subtotal + charge)).first()).toBeVisible();
  await expect(page.getByText("Pay on your phone")).toBeVisible();
  await expect(page.getByText("Or transfer")).toBeVisible();
  await expect(page.getByText(/Account expires in/)).toBeVisible();

  // K-06 paid: order number, with the bar, receipt with service charge
  await page.getByRole("button", { name: "Simulate card payment" }).click();
  await expect(page.getByText("Your order number")).toBeVisible();
  await expect(page.getByText(/with the bar/)).toBeVisible();
  await expect(page.getByText("Service charge")).toBeVisible();
  await expect(page.getByText(formatNaira(subtotal + charge)).last()).toBeVisible();
});

test("K-04 returning guest: phone number fills in the name", async ({ page }) => {
  await page.goto("/kiosk");
  await page.getByRole("button", { name: /Order Now/ }).click();
  await page.getByRole("button", { name: "Add Jungle Bird" }).click();
  await page.getByRole("button", { name: /Review order/ }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await typePhone(page, TESTER.digits);
  await expect(page.getByText(/Welcome back/)).toBeVisible();
  // The name step is already answered, so the guest goes straight to choosing a seat.
  await expect(page.getByRole("button", { name: `Your name: ${TESTER.name}. Change` })).toBeVisible();
  await expect(page.getByPlaceholder("First name or nickname")).toHaveCount(0);
});

test("K-04 the phone number is optional: Skip it, or finish a half-typed one", async ({ page }) => {
  await page.goto("/kiosk");
  await page.getByRole("button", { name: /Order Now/ }).click();
  await page.getByRole("button", { name: "Add Negroni" }).click();
  await page.getByRole("button", { name: /Review order/ }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("(optional)")).toBeVisible();

  // A half-typed number has to be finished or cleared before the order can go.
  await typePhone(page, "0803");
  await expect(page.getByRole("button", { name: "Skip", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: /^Your name:/ }).click();
  await fillKioskName(page, NAME_ONLY);
  await page.getByRole("button", { name: "At the bar", exact: true }).click();
  await expect(page.getByText("Finish the 11-digit number, or clear it to skip.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pay at the bar", exact: true })).toBeDisabled();

  // Cleared and skipped: a name and a seat are enough.
  await page.getByRole("button", { name: /^Your phone number: 0803/ }).click();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Your phone number: Skipped/ })).toBeVisible();
  await page.getByRole("button", { name: "Pay at the bar", exact: true }).click();
  if (await guestPhoneOptional()) {
    await expect(page.getByText("Your order number")).toBeVisible();
  } else {
    // The database hasn't had migration 20261217000100 yet: the guest is told plainly what to do.
    await expect(page.getByText("Please add your phone number to continue.")).toBeVisible();
  }
});

test("K-05 transfer payment marks the order paid", async ({ page }) => {
  await page.goto("/kiosk");
  await page.getByRole("button", { name: /Order Now/ }).click();
  await page.getByRole("button", { name: "Add Jungle Bird" }).click();
  await checkout(page, TESTER.name, TESTER.digits, "Table 3");
  await page.getByRole("button", { name: /Continue to payment/ }).click();
  await page.getByRole("button", { name: "Simulate transfer" }).click();
  await expect(page.getByText("Your order number")).toBeVisible();
  await expect(page.getByText(/bring it to Table 3/)).toBeVisible();
});

test("K-08 pay at the bar: no service charge, sent to the bar as unpaid", async ({ page }) => {
  await page.goto("/kiosk");
  await page.getByRole("button", { name: /Order Now/ }).click();
  await page.getByRole("button", { name: "Add Negroni" }).click();
  await checkout(page, TESTER.name, TESTER.digits, "At the bar");
  await page.getByRole("button", { name: "Pay at the bar", exact: true }).click();
  await expect(page.getByText("Your order number")).toBeVisible();
  await expect(page.getByText(/Pay ₦20,000 at the bar/)).toBeVisible();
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

test("K-10 VIP membership shows the three levels", async ({ page }) => {
  await page.goto("/kiosk");
  await page.getByRole("button", { name: /VIP Membership/ }).click();
  for (const tier of ["Classic", "Gold", "Black"]) await expect(page.getByRole("heading", { name: tier, exact: true })).toBeVisible();
});

test("Start over empties the order", async ({ page }) => {
  await page.goto("/kiosk");
  await page.getByRole("button", { name: /Order Now/ }).click();
  await page.getByRole("button", { name: "Add Jungle Bird" }).click();
  await expect(page.getByRole("button", { name: /Review order/ })).toBeVisible();
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(page.getByRole("button", { name: /Order Now/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Review order/ })).toHaveCount(0);
});

test("Idle: asks 'Still there?' after 45 s and resets to home at 60 s", async ({ page }) => {
  await page.clock.install();
  await page.goto("/kiosk");
  await page.getByRole("button", { name: /Order Now/ }).click();
  await page.getByRole("button", { name: "Add Jungle Bird" }).click();
  await page.clock.fastForward("00:47");
  await expect(page.getByText("Still there?")).toBeVisible();
  await page.clock.fastForward("00:15");
  await expect(page.getByText("Still there?")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Order Now/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Review order/ })).toHaveCount(0);
});

test("K-07 payment screen holds 5 minutes, then asks 'Still paying?'", async ({ page }) => {
  await page.clock.install();
  await page.goto("/kiosk");
  await page.getByRole("button", { name: /Order Now/ }).click();
  await page.getByRole("button", { name: "Add Jungle Bird" }).click();
  await checkout(page, TESTER.name, TESTER.digits, "At the bar");
  await page.getByRole("button", { name: /Continue to payment/ }).click();
  await expect(page.getByText("Pay to send your order")).toBeVisible();
  await page.clock.fastForward("01:00");
  await expect(page.getByText("Still there?")).toHaveCount(0); // the idle reset never interrupts a payment
  await page.clock.fastForward("04:05");
  await expect(page.getByText("Still paying?")).toBeVisible();
  await page.getByRole("button", { name: /Yes, I.m still paying/ }).click();
  await expect(page.getByText("Still paying?")).toHaveCount(0);
  await page.getByRole("button", { name: "Cancel order" }).first().click();
  await expect(page.getByRole("button", { name: /Order Now/ })).toBeVisible();
});
