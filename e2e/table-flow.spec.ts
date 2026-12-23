import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { describeSplit, formatNaira, remainingShares, splitEqually, tableCharges } from "../lib/money";
import { barStartsPreparing, callWaiterAtTable, guestPhoneOptional, markNamedTestGuestsSample, markTestGuestsSample, openAlerts, openSharedTab, openTableAlerts, payOnPos, qrScanCount, resetTable, tabBalance, waiterConfirms, waiterServesAll } from "./db";

// Table QR (T-01…T-09) as one evening at table 11: two guests share the table's tab, the waiter and bar act
// through the database (their screens aren't built yet), and the table pays with an equal split.

const TABLE = 11;
const TOKEN = "sample-table-11";
const ONE = { digits: "08000000901", e164: "+2348000000901", name: "Tester One" };
const TWO = { digits: "08000000902", e164: "+2348000000902", name: "Tester Two" };

test.describe.configure({ mode: "serial" });

let ctxOne: BrowserContext;
let ctxTwo: BrowserContext;
let one: Page;
let two: Page;
let tabId = "";

test.beforeAll(async ({ browser }) => {
  await resetTable(TABLE);
  const options = { viewport: PHONE, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
  ctxOne = await browser.newContext(options);
  ctxTwo = await browser.newContext(options);
  one = await ctxOne.newPage();
  two = await ctxTwo.newPage();
});

test.afterAll(async () => {
  await ctxOne?.close();
  await ctxTwo?.close();
  await resetTable(TABLE);
  await markTestGuestsSample([ONE.e164, TWO.e164]);
});

async function join(page: Page, who: typeof ONE, type: "Shared tab" | "Individual tab", action: RegExp) {
  await page.locator('input[type="tel"]').fill(who.digits);
  const name = page.getByPlaceholder("First name or nickname");
  await name.fill(who.name);
  await page.getByRole("button", { name: new RegExp(type) }).click();
  await page.getByRole("button", { name: action }).click();
}

const billButton = (page: Page) => page.getByRole("button", { name: /live bill/ });
const orderBar = (page: Page) => page.getByRole("region", { name: "Your order so far" });
// E2E_SHOTS=<folder> saves a phone screenshot at each step, for checking the screens against the Figma.
// The guests' phones. E2E_TABLE_VIEWPORT=834x1194 runs the same flow at the tablet frames' width.
const [w, h] = (process.env.E2E_TABLE_VIEWPORT ?? "390x844").split("x").map(Number);
const PHONE = { width: w, height: h };

const snap = async (page: Page, name: string) => {
  if (!process.env.E2E_SHOTS) return;
  await page.waitForTimeout(400); // let sheets finish rising
  await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}.png` });
};
// v2: the bill is its own page, a region named "Table’s bill" or "Your bill".
const bill = (page: Page) => page.getByRole("region", { name: /bill/ });
const addButton = (page: Page, item: string) => page.getByRole("button", { name: `Add ${item}`, exact: true }).first();

test("T-00 an inactive or made-up code shows a clear message", async ({ page }) => {
  await page.goto("/t/not-a-real-table-code");
  await expect(page.getByRole("heading", { name: "This QR code no longer works" })).toBeVisible();
});

test("T-01 scanning opens the table page, with no account, and records the scan", async () => {
  const before = await qrScanCount(TOKEN);
  await one.goto(`/t/${TOKEN}`);
  await expect(one.getByText(`Table ${TABLE}`).first()).toBeVisible();
  await expect(one.getByText(/Cocktail of the Month/)).toBeVisible();
  for (const label of ["Menu", "Create Your Drink", "Book The Lounge", "VIP Membership"]) await expect(one.getByRole("button", { name: new RegExp(label) })).toBeVisible();
  await expect.poll(() => qrScanCount(TOKEN)).toBe(before + 1);
  await snap(one, "01-home");
});

test("Menu: a section tab jumps there and turns gold; items open on their own page; Add puts them in the order", async () => {
  await one.getByRole("button", { name: /Cocktails, drinks and food/ }).click();
  await expect(one.getByRole("heading", { name: "Menu" })).toBeVisible();
  await one.getByRole("button", { name: "Whiskey", exact: true }).click();
  await expect(one.getByRole("button", { name: "Whiskey", exact: true })).toHaveClass(/bg-gold/);
  await one.evaluate(() => window.scrollTo(0, 0));
  await one.getByRole("button", { name: "About Negroni" }).first().click();
  await expect(one.getByText("Note for the bar", { exact: true })).toBeVisible();
  await snap(one, "02-drink");
  await one.getByPlaceholder("e.g. no ice, extra spicy").fill("Less ice");
  await one.getByRole("button", { name: /^Add · ₦20,000/ }).click();
  await addButton(one, "Jungle Bird").click();
  // Add turns into − 1 + under the photo.
  await expect(one.getByRole("button", { name: "One more Jungle Bird" }).first()).toBeVisible();
  // v2: the order pill reads "2 items • View order"; its accessible name carries the total too.
  await expect(orderBar(one)).toContainText("2 items • View order");
  await expect(orderBar(one).getByRole("button", { name: /^2 items, ₦43,000\. View order$/ })).toBeVisible();
  await snap(one, "03-menu-cart");
});

test("T-02/T-03 first send asks for name and phone once, then the first order waits for the waiter", async () => {
  await one.getByRole("button", { name: /View order/ }).click();
  await expect(one.getByText(/10% service fee and 5% consumption tax/)).toBeVisible();
  await snap(one, "04-cart");
  // A guest who hasn't joined sees the Join card on Your order, in place of Send order.
  await expect(one.getByRole("button", { name: "Send order", exact: true })).toHaveCount(0);
  await expect(one.getByRole("heading", { name: `Join Table ${TABLE}` })).toBeVisible();
  // Nothing is chosen at first: tapping Join says what's missing.
  await one.getByRole("button", { name: /Join and send order/ }).click();
  await expect(one.getByText("Choose Shared tab or Individual tab to join.")).toBeVisible();
  await expect(one.getByText("Add your name or a nickname.")).toBeVisible();
  await snap(one, "05-join-hints");
  await join(one, ONE, "Shared tab", /Join and send order/);
  await expect(one.getByRole("heading", { name: "Waiting for confirmation" })).toBeVisible();
  await expect(one.getByText(/will confirm it before it.s made/)).toBeVisible();
  await snap(one, "06-waiting");
  await one.getByRole("button", { name: "Back to menu" }).click();
  tabId = (await openSharedTab(TABLE))!.id;
  expect(tabId).toBeTruthy();
});

test("T-04 live bill: floating button bottom right, items with status and the breakdown", async () => {
  const fab = billButton(one);
  await expect(fab).toContainText("Bill");
  const box = (await fab.boundingBox())!;
  const vp = one.viewportSize()!;
  expect(box.x + box.width).toBeGreaterThan(vp.width - (vp.width >= 768 ? 80 : 40)); // 67 px in from the edge on a tablet
  expect(box.y + box.height).toBeGreaterThan(vp.height - 120);
  await fab.click();
  await expect(one.getByRole("heading", { name: /Table.s bill/ })).toBeVisible();
  await expect(bill(one).getByText("Waiting", { exact: true }).first()).toBeVisible();
  const c = tableCharges(43_000_00);
  await expect(one.getByText(formatNaira(c.subtotalKobo)).first()).toBeVisible();
  await expect(one.getByText("Service fee (10%)")).toBeVisible();
  await expect(one.getByText(formatNaira(c.serviceFeeKobo))).toBeVisible();
  await expect(one.getByText("Consumption tax (5%)")).toBeVisible();
  await expect(one.getByText(formatNaira(c.consumptionTaxKobo))).toBeVisible();
  await expect(one.getByText(formatNaira(c.totalKobo)).first()).toBeVisible();
  await snap(one, "07-bill");
});

test("Until the waiter confirms: Pay now and Order more are locked, and more orders can't be sent", async () => {
  await expect(one.getByRole("button", { name: "Pay now" })).toBeDisabled();
  await expect(one.getByRole("button", { name: "Order more" })).toBeDisabled();
  await one.keyboard.press("Escape");
  await addButton(one, "Negroni").click();
  await one.getByRole("button", { name: /View order/ }).click();
  await expect(one.getByRole("button", { name: "Send order" })).toBeDisabled();
  await expect(one.getByText(/confirming the table.s first order/)).toBeVisible();
  // Empty the cart again.
  await one.getByRole("button", { name: /One less/ }).first().click();
  await one.keyboard.press("Escape");
});

test("T-05 while the waiter hasn't confirmed, a guest can remove their own item", async () => {
  await billButton(one).click();
  const lagos = bill(one).locator("li", { hasText: "Jungle Bird" });
  await lagos.getByRole("button", { name: "Remove" }).click();
  const confirm = one.getByRole("dialog", { name: "Remove Jungle Bird?" });
  await expect(confirm.getByText(/hasn.t confirmed it yet/)).toBeVisible();
  await snap(one, "08-remove");
  // "Keep it" closes the dialog and leaves the item on the bill.
  await confirm.getByRole("button", { name: "Keep it" }).click();
  await expect(confirm).toHaveCount(0);
  await expect(lagos.getByText("Removed")).toHaveCount(0);
  await lagos.getByRole("button", { name: "Remove" }).click();
  await confirm.getByRole("button", { name: "Remove it" }).click();
  await expect(confirm).toHaveCount(0);
  await expect(lagos.getByText("Removed")).toBeVisible();
  await expect(bill(one).getByText(formatNaira(tableCharges(20_000_00).totalKobo)).first()).toBeVisible();
  await one.keyboard.press("Escape");
});

test("T-03/T-04 waiter confirms; the guest's bill updates live without a refresh", async () => {
  await billButton(one).click();
  const started = Date.now();
  expect(await waiterConfirms(tabId)).toBe(1);
  await expect(bill(one).getByText("Confirmed by waiter").first()).toBeVisible({ timeout: 20_000 });
  const ms = Date.now() - started;
  test.info().annotations.push({ type: "live update", description: `${ms} ms from waiter confirm to the guest's screen (dev server)` });
  await expect(one.getByRole("button", { name: "Order more" })).toBeEnabled();
  await expect(one.getByRole("status").getByText("Order confirmed")).toBeVisible();
  await snap(one, "09-confirmed");
});

test("T-05 once sent, the guest can't remove items; the bar's progress shows live", async () => {
  const martini = bill(one).locator("li", { hasText: "Negroni" });
  await expect(martini.getByText("Confirmed by waiter")).toBeVisible();
  // Remove now explains why not, and offers to call the waiter, instead of taking it off.
  await martini.getByRole("button", { name: "Remove" }).click();
  const tooLate = one.getByRole("dialog", { name: /^Negroni can.t be removed/ });
  await expect(tooLate.getByText(/already gone to the bar, so it can.t come off the bill from here/)).toBeVisible();
  await expect(tooLate.getByRole("button", { name: "Call waiter" })).toBeVisible();
  await snap(one, "10-too-late");
  await tooLate.getByRole("button", { name: "Close" }).click();
  await expect(tooLate).toHaveCount(0);
  await expect(martini.getByText("Removed")).toHaveCount(0);
  expect(await barStartsPreparing(tabId)).toBeGreaterThan(0);
  await expect(martini.getByText("Being prepared")).toBeVisible({ timeout: 20_000 });
});

test("T-02 a second guest joins the same tab and sees everyone's items labelled by name", async () => {
  await two.goto(`/t/${TOKEN}`);
  await two.getByRole("button", { name: /Cocktails, drinks and food/ }).click();
  await addButton(two, "Paloma").click();
  await two.getByRole("button", { name: /View order/ }).click();
  await join(two, TWO, "Shared tab", /Join and send order/);
  await expect(two.getByRole("status").getByText(/Order #\d+ sent/)).toBeVisible(); // later orders skip confirmation
  await billButton(two).click();
  await expect(bill(two).getByText(`with ${ONE.name}`)).toBeVisible();
  await expect(bill(two).locator("li", { hasText: "Negroni" })).toContainText(ONE.name);
  await expect(bill(two).locator("li", { hasText: "Paloma" })).toContainText("You");
  await snap(two, "11-bill-shared");
  await two.keyboard.press("Escape");
});

test("T-03 an order tapped while the phone is offline is held, then sent once the connection is back", async () => {
  await one.goto(`/t/${TOKEN}`);
  await one.getByRole("button", { name: /Cocktails, drinks and food/ }).click();
  await addButton(one, "Paloma").click();
  await one.getByRole("button", { name: /View order/ }).click();
  await one.context().setOffline(true);
  await one.getByRole("button", { name: "Send order" }).click();
  await expect(one.getByRole("status").getByText(/No connection/)).toBeVisible();
  await expect(one.getByRole("heading", { name: "Your order wasn’t sent" })).toHaveCount(0);
  await one.context().setOffline(false);
  await expect(one.getByRole("status").getByText(/Order #\d+ sent/)).toBeVisible({ timeout: 30_000 });
  await billButton(one).click();
  await expect(bill(one).locator("li", { hasText: "Paloma" }).filter({ hasText: "You" })).toBeVisible({ timeout: 20_000 });
  await one.keyboard.press("Escape");
});

test("T-06 Call waiter (in the header) asks first, then alerts the table's waiter", async () => {
  await one.goto(`/t/${TOKEN}`);
  await one.getByRole("button", { name: "Call waiter" }).click();
  const sheet = one.getByRole("dialog", { name: "Call your waiter?" });
  await expect(sheet.getByText(`will come to table ${TABLE}`)).toBeVisible();
  await snap(one, "12-call");
  await sheet.getByRole("button", { name: /^Call / }).click();
  await expect(one.getByRole("status").getByText("has been called")).toBeVisible();
  await expect(one.getByText(`They’re on their way to Table ${TABLE}.`)).toBeVisible();
  await expect.poll(async () => (await openAlerts(tabId, "help")).length).toBe(1);
  await expect(one.getByRole("button", { name: "Waiter is coming" })).toBeVisible();
});

test("T-06 a guest can call the waiter before joining the table", async ({ browser }) => {
  await resetTable(10);
  const ctx = await browser.newContext({ viewport: PHONE, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  try {
    const page = await ctx.newPage();
    await page.goto("/t/sample-table-10");
    await page.getByRole("button", { name: "Call waiter" }).click();
    await page.getByRole("dialog", { name: "Call your waiter?" }).getByRole("button", { name: /^Call / }).click();
    if (await callWaiterAtTable()) {
      // No name, no tab: the waiter is still called, and the alert says "a guest".
      await expect(page.getByRole("status").getByText("has been called")).toBeVisible();
      await expect(page.getByRole("button", { name: "Waiter is coming" })).toBeVisible();
      await expect(page.getByRole("dialog", { name: "Join the table" })).toHaveCount(0);
      const alerts = await openTableAlerts(10, "help");
      expect(alerts).toHaveLength(1);
      expect(alerts[0].tab_id).toBeNull();
      expect(alerts[0].message).toBe("Table 10: a guest asked for help");
      // Tapping again while the waiter hasn't answered adds nothing.
      await page.reload();
      await expect(page.getByRole("button", { name: "Waiter is coming" })).toBeDisabled();
    } else {
      // The database hasn't had migration 20261222000100 yet: the guest is asked to join first, as before.
      await expect(page.getByRole("dialog", { name: "Join the table" })).toBeVisible();
    }
  } finally {
    await ctx.close();
    await resetTable(10);
  }
});

test("T-02 rescanning on the same phone returns to the same tab", async () => {
  await one.reload();
  await expect(one.getByRole("heading", { name: `Welcome back, ${ONE.name}` })).toBeVisible();
  await expect(billButton(one)).toContainText("Bill");
});

test("T-07 Pay now stays locked until everything on the bill has been served", async () => {
  await billButton(one).click();
  await expect(one.getByRole("button", { name: "Pay now" })).toBeDisabled();
  await expect(one.getByText("Pay now opens once everything is served.")).toBeVisible();
  expect(await waiterServesAll(tabId)).toBeGreaterThan(0);
  await expect(one.getByRole("button", { name: "Pay now" })).toBeEnabled({ timeout: 20_000 });
});

test("T-07 Pay now: equal split across 3, waiter alerted with each amount", async () => {
  await one.getByRole("button", { name: "Pay now" }).click();
  await expect(one.getByRole("heading", { name: "Summary" })).toBeVisible();
  await one.getByRole("button", { name: /Split equally/ }).click();
  await one.getByRole("button", { name: "More payers" }).click();
  await expect(one.getByLabel("Number of payers")).toHaveText("3");
  await expect(one.getByText("Bill 3", { exact: true })).toBeVisible();
  await snap(one, "13-split");
  await one.getByRole("button", { name: "Call waiter to pay" }).click();
  await expect(bill(one).getByText(/is bringing the POS/)).toBeVisible();

  const balance = await tabBalance(tabId);
  const expected = splitEqually(balance, 3);
  expect(expected.reduce((a, b) => a + b, 0)).toBe(balance);
  for (const amount of expected) await expect(bill(one).getByText(formatNaira(amount)).first()).toBeVisible();
  const alerts = await openAlerts(tabId, "bill_request");
  expect(alerts).toHaveLength(1);
  // Since migration 20261222000200 the alert says what to collect ("collect ₦X from each of 3 payers"); before it, it
  // listed every share.
  if (alerts[0].message.includes("collect ")) expect(alerts[0].message).toContain(`collect ${describeSplit(expected)}`);
  else expect(alerts[0].message).toContain("3 payers");
});

test("T-07 after the first payer pays, the guest sees the same shares as the waiter: what's left among the rest", async () => {
  const [first] = splitEqually(await tabBalance(tabId), 3);
  await payOnPos(tabId, first, "E2E-POS-1");
  const left = await tabBalance(tabId);
  const shares = remainingShares(left, 3, 1)!; // the waiter tablet's figures (lib/data/staff.ts uses the same helper)
  expect(shares).toHaveLength(2);
  for (const [i, amount] of shares.entries()) {
    await expect(bill(one).locator("li", { hasText: `Bill ${i + 2}` })).toContainText(formatNaira(amount), { timeout: 20_000 });
  }
  await expect(bill(one).locator("li", { hasText: "Bill 3" })).toBeVisible();
  // Bill 1 is listed as paid, with what was paid.
  await expect(bill(one).locator("li", { hasText: "Bill 1" })).toContainText("Paid");
  await expect(bill(one).locator("li", { hasText: "Bill 1" })).toContainText(formatNaira(first));
});

test("T-08 after the POS payments the receipt page opens by itself", async () => {
  const amounts = remainingShares(await tabBalance(tabId), 3, 1)!;
  for (const [i, amount] of amounts.entries()) await payOnPos(tabId, amount, `E2E-POS-${i + 2}`);
  await expect(one.getByRole("heading", { name: `Thank you, ${ONE.name}` })).toBeVisible({ timeout: 20_000 });
  await expect(one.getByText("Bill 1 · Paid by card")).toBeVisible();
  await expect(one.getByText(/E2E-POS/)).toHaveCount(0); // POS references are for staff only
  await expect(one.getByRole("button", { name: "Start a new order" })).toBeVisible();
  await snap(one, "14-paid");
});

test("A first order the waiter turns down: the guest sees why, and Edit order puts it back in the cart", async () => {
  // A fresh shared tab for the table; its first order waits for the waiter again.
  await one.getByRole("button", { name: "Start a new order" }).click();
  await addButton(one, "Jungle Bird").click();
  await one.getByRole("button", { name: /View order/ }).click();
  await one.getByRole("button", { name: "Send order" }).click();
  await expect(one.getByRole("heading", { name: "Waiting for confirmation" })).toBeVisible();
  const shared = (await openSharedTab(TABLE))!.id;
  expect(await waiterConfirms(shared, false)).toBe(1);
  await expect(one.getByRole("heading", { name: /We couldn.t take that order/ })).toBeVisible({ timeout: 20_000 });
  await expect(one.getByText(/says: “Out of stock\.” Nothing was added to your bill/)).toBeVisible();
  await snap(one, "15-rejected");
  await one.getByRole("button", { name: "Edit order" }).click();
  await expect(one.getByRole("heading", { name: "Your order" })).toBeVisible();
  await expect(one.getByText("Jungle Bird").first()).toBeVisible();
});

test("Start my own tab: explains first, then new orders go on the guest's own bill", async () => {
  // Send the edited order again (the cart is open from Edit order); it waits for the waiter as the table's first.
  await one.getByRole("button", { name: "Send order" }).click();
  await expect(one.getByRole("heading", { name: "Waiting for confirmation" })).toBeVisible();
  const shared = (await openSharedTab(TABLE))!.id;
  await waiterConfirms(shared);
  // Confirmed: the waiting page moves on to the menu by itself, with the toast.
  await expect(one.getByRole("status").getByText("Order confirmed")).toBeVisible({ timeout: 20_000 });
  await expect(one.getByRole("heading", { name: "Menu" })).toBeVisible();

  await billButton(one).click();
  await one.getByRole("button", { name: "Start my own tab instead" }).click();
  const dialog = one.getByRole("dialog", { name: "Start your own bill?" });
  await expect(dialog).toContainText(/stays on the table.s bill/);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);

  await one.getByRole("button", { name: "Start my own tab instead" }).click();
  await dialog.getByRole("button", { name: "Start my own bill" }).click();
  await expect(one.getByRole("heading", { name: "Your bill" })).toBeVisible({ timeout: 20_000 });
  await expect(bill(one).getByText("Jungle Bird")).toHaveCount(0); // earlier items stay on the table's tab
  expect(await tabBalance(shared)).toBeGreaterThan(0);
});

test("T-02 a guest can join with a name only: the phone number is optional", async ({ browser }) => {
  const NAME_ONLY = "Tester Three";
  await resetTable(10);
  const ctx = await browser.newContext({ viewport: PHONE, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  try {
    const page = await ctx.newPage();
    await page.goto("/t/sample-table-10");
    await page.getByRole("button", { name: /Cocktails, drinks and food/ }).click();
    await addButton(page, "Jungle Bird").click();
    await page.getByRole("button", { name: /View order/ }).click();
    await expect(page.getByText("Phone number (optional)")).toBeVisible();
    // A half-typed number is still caught.
    await page.locator('input[type="tel"]').fill("0803");
    await page.getByPlaceholder("First name or nickname").fill(NAME_ONLY);
    await page.getByRole("button", { name: /Shared tab/ }).click();
    await page.getByRole("button", { name: /Join and send order/ }).click();
    await expect(page.getByText(/Enter the 11-digit phone number/)).toBeVisible();
    // No number at all is fine.
    await page.locator('input[type="tel"]').fill("");
    await page.getByRole("button", { name: /Join and send order/ }).click();
    if (await guestPhoneOptional()) {
      await expect(page.getByRole("heading", { name: "Waiting for confirmation" })).toBeVisible();
      await page.reload(); // the session cookie, not a phone number, brings them back to their tab
      await expect(page.getByRole("heading", { name: `Welcome back, ${NAME_ONLY}` })).toBeVisible();
    } else {
      // The database hasn't had migration 20261217000100 yet: the guest is told plainly what to do.
      await expect(page.getByText("Please add your phone number to continue.")).toBeVisible();
    }
  } finally {
    await ctx.close();
    await resetTable(10);
    await markNamedTestGuestsSample([NAME_ONLY]);
  }
});
