import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { formatNaira, remainingShares, splitEqually, tableCharges } from "../lib/money";
import { barStartsPreparing, markTestGuestsSample, openAlerts, openSharedTab, payOnPos, qrScanCount, resetTable, tabBalance, waiterConfirms, waiterServesAll } from "./db";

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
  const options = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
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

async function join(page: Page, who: typeof ONE, type: "The table's tab" | "My own tab", action: RegExp) {
  await page.locator('input[type="tel"]').fill(who.digits);
  const name = page.getByPlaceholder("First name or nickname");
  await name.fill(who.name);
  await page.getByRole("button", { name: new RegExp(type) }).click();
  await page.getByRole("button", { name: action }).click();
}

const billButton = (page: Page) => page.getByRole("button", { name: /live bill/ });
// The bill opens in a sheet over the page; the menu stays underneath, so look inside the sheet.
const bill = (page: Page) => page.getByRole("dialog", { name: /bill/ });
const addButton = (page: Page, item: string) => page.getByRole("button", { name: `Add ${item}`, exact: true }).first();

test("T-00 an inactive or made-up code shows a clear message", async ({ page }) => {
  await page.goto("/t/not-a-real-table-code");
  await expect(page.getByText("This table code isn't active")).toBeVisible();
});

test("T-01 scanning opens the table page, with no account, and records the scan", async () => {
  const before = await qrScanCount(TOKEN);
  await one.goto(`/t/${TOKEN}`);
  await expect(one.getByText(`Table ${TABLE}`)).toBeVisible();
  await expect(one.getByText(/Cocktail of the Month/)).toBeVisible();
  for (const label of ["Menu", "Create Your Drink", "Book the Lounge"]) await expect(one.getByRole("button", { name: new RegExp(label) })).toBeVisible();
  await expect.poll(() => qrScanCount(TOKEN)).toBe(before + 1);
});

test("Menu: a section tab jumps there and turns gold; items open in a sheet; Add puts them in the order", async () => {
  await one.getByRole("button", { name: /Cocktails, drinks and food/ }).click();
  await expect(one.getByRole("heading", { name: "Menu" })).toBeVisible();
  await one.getByRole("button", { name: "Straight Servings", exact: true }).click();
  await expect(one.getByRole("button", { name: "Straight Servings", exact: true })).toHaveClass(/bg-gold/);
  await one.evaluate(() => window.scrollTo(0, 0));
  await one.getByRole("button", { name: "About Guinness Martini" }).first().click();
  await expect(one.getByText("Note for the bar")).toBeVisible();
  await one.getByPlaceholder("e.g. no ice, extra spicy").fill("Less ice");
  await one.getByRole("button", { name: /^Add · ₦16,000/ }).click();
  await addButton(one, "Lagos Waters").click();
  await expect(one.getByRole("button", { name: /View order/ })).toContainText("₦30,000");
});

test("T-02/T-03 first send asks for name and phone once, then the first order waits for the waiter", async () => {
  await one.getByRole("button", { name: /View order/ }).click();
  await expect(one.getByText(/10% service fee and 5% consumption tax/)).toBeVisible();
  await one.getByRole("button", { name: "Send order" }).click();
  await expect(one.getByRole("heading", { name: `Join Table ${TABLE}` })).toBeVisible();
  await join(one, ONE, "The table's tab", /Join and send order/);
  await expect(one.getByText(/Your waiter will confirm it/)).toBeVisible();
  tabId = (await openSharedTab(TABLE))!.id;
  expect(tabId).toBeTruthy();
});

test("T-04 live bill: floating button bottom right, items with status and the breakdown", async () => {
  const fab = billButton(one);
  await expect(fab).toContainText("Table's bill");
  const box = (await fab.boundingBox())!;
  const vp = one.viewportSize()!;
  expect(box.x + box.width).toBeGreaterThan(vp.width - 40);
  expect(box.y + box.height).toBeGreaterThan(vp.height - 120);
  await fab.click();
  await expect(one.getByRole("heading", { name: "Table's bill" })).toBeVisible();
  await expect(one.getByText("Waiting for your waiter to confirm")).toBeVisible();
  const c = tableCharges(30_000_00);
  await expect(one.getByText(formatNaira(c.subtotalKobo)).first()).toBeVisible();
  await expect(one.getByText("Service fee (10%)")).toBeVisible();
  await expect(one.getByText(formatNaira(c.serviceFeeKobo))).toBeVisible();
  await expect(one.getByText("Consumption tax (5%)")).toBeVisible();
  await expect(one.getByText(formatNaira(c.consumptionTaxKobo))).toBeVisible();
  await expect(one.getByText(formatNaira(c.totalKobo)).first()).toBeVisible();
});

test("Until the waiter confirms: Ready to pay and Order more are locked, and more orders can't be sent", async () => {
  await expect(one.getByRole("button", { name: "Ready to pay" })).toBeDisabled();
  await expect(one.getByRole("button", { name: "Order more" })).toBeDisabled();
  await one.keyboard.press("Escape");
  await addButton(one, "Guinness Martini").click();
  await one.getByRole("button", { name: /View order/ }).click();
  await expect(one.getByRole("button", { name: "Send order" })).toBeDisabled();
  await expect(one.getByText(/confirming the table.s first order/)).toBeVisible();
  // Empty the cart again.
  await one.getByRole("button", { name: "Less" }).click();
  await one.keyboard.press("Escape");
});

test("T-05 while the waiter hasn't confirmed, a guest can remove their own item", async () => {
  await billButton(one).click();
  const lagos = bill(one).locator("li", { hasText: "Lagos Waters" });
  await lagos.getByRole("button", { name: "Remove" }).click();
  const confirm = one.getByRole("alertdialog", { name: "Remove this item?" });
  await expect(confirm.getByText("Lagos Waters")).toBeVisible();
  // "Keep it" closes the dialog and leaves the item on the bill.
  await confirm.getByRole("button", { name: "Keep it" }).click();
  await expect(confirm).toHaveCount(0);
  await expect(lagos.getByText("Removed")).toHaveCount(0);
  await lagos.getByRole("button", { name: "Remove" }).click();
  await confirm.getByRole("button", { name: "Remove item" }).click();
  await expect(confirm).toHaveCount(0);
  await expect(lagos.getByText("Removed")).toBeVisible();
  await expect(bill(one).getByText(formatNaira(tableCharges(16_000_00).totalKobo)).first()).toBeVisible();
  await one.keyboard.press("Escape");
});

test("T-03/T-04 waiter confirms; the guest's bill updates live without a refresh", async () => {
  await billButton(one).click();
  const started = Date.now();
  expect(await waiterConfirms(tabId)).toBe(1);
  await expect(one.getByText("Sent to the bar and kitchen")).toBeVisible({ timeout: 20_000 });
  const ms = Date.now() - started;
  test.info().annotations.push({ type: "live update", description: `${ms} ms from waiter confirm to the guest's screen (dev server)` });
  await expect(one.getByRole("button", { name: "Order more" })).toBeEnabled();
});

test("T-05 once sent, the guest can't remove items; the bar's progress shows live", async () => {
  const martini = bill(one).locator("li", { hasText: "Guinness Martini" });
  await expect(martini.getByText("Sent", { exact: true })).toBeVisible();
  await expect(martini.getByRole("button", { name: "Remove" })).toHaveCount(0);
  expect(await barStartsPreparing(tabId)).toBeGreaterThan(0);
  await expect(martini.getByText("Preparing")).toBeVisible({ timeout: 20_000 });
});

test("T-02 a second guest joins the same tab and sees everyone's items labelled by name", async () => {
  await two.goto(`/t/${TOKEN}`);
  await two.getByRole("button", { name: /Cocktails, drinks and food/ }).click();
  await addButton(two, "Smoky Sunset").click();
  await two.getByRole("button", { name: /View order/ }).click();
  await two.getByRole("button", { name: "Send order" }).click();
  await join(two, TWO, "The table's tab", /Join and send order/);
  await expect(two.getByText(/sent to the bar and kitchen/)).toBeVisible(); // later orders skip confirmation
  await billButton(two).click();
  await expect(bill(two).getByText(`with ${ONE.name}`)).toBeVisible();
  await expect(bill(two).locator("li", { hasText: "Guinness Martini" })).toContainText(ONE.name);
  await expect(bill(two).locator("li", { hasText: "Smoky Sunset" })).toContainText("You");
  await two.keyboard.press("Escape");
});

test("T-06 Call table waiter alerts the table's waiter", async () => {
  await one.goto(`/t/${TOKEN}`);
  await one.getByRole("button", { name: /Call table waiter/ }).click();
  await expect(one.getByText("Your waiter is on the way.")).toBeVisible();
  await expect.poll(async () => (await openAlerts(tabId, "help")).length).toBe(1);
  await expect(one.getByRole("button", { name: /Waiter is on the way/ })).toBeVisible();
});

test("T-02 rescanning on the same phone returns to the same tab", async () => {
  await one.reload();
  await expect(one.getByRole("heading", { name: `Hi ${ONE.name}` })).toBeVisible();
  await expect(billButton(one)).toContainText("Table's bill");
});

test("T-07 Ready to pay stays locked until everything on the bill has been served", async () => {
  await billButton(one).click();
  await expect(one.getByRole("button", { name: "Ready to pay" })).toBeDisabled();
  await expect(one.getByText("You can pay once everything you've ordered has been served.")).toBeVisible();
  expect(await waiterServesAll(tabId)).toBeGreaterThan(0);
  await expect(one.getByRole("button", { name: "Ready to pay" })).toBeEnabled({ timeout: 20_000 });
});

test("T-07 Ready to pay: equal split across 3, waiter alerted with each amount", async () => {
  await one.getByRole("button", { name: "Ready to pay" }).click();
  await one.getByRole("button", { name: "Split equally" }).click();
  await bill(one).getByRole("button", { name: "More", exact: true }).click();
  await expect(one.getByText(/3 payers/)).toBeVisible();
  await one.getByRole("button", { name: "Call waiter to pay" }).click();
  await expect(one.getByText("Your waiter is bringing the card machine")).toBeVisible();

  const balance = await tabBalance(tabId);
  const expected = splitEqually(balance, 3);
  expect(expected.reduce((a, b) => a + b, 0)).toBe(balance);
  for (const amount of expected) await expect(bill(one).getByText(formatNaira(amount)).first()).toBeVisible();
  const alerts = await openAlerts(tabId, "bill_request");
  expect(alerts).toHaveLength(1);
  expect(alerts[0].message).toContain("3 payers");
});

test("T-07 after the first payer pays, the guest sees the same shares as the waiter: what's left among the rest", async () => {
  const [first] = splitEqually(await tabBalance(tabId), 3);
  await payOnPos(tabId, first, "E2E-POS-1");
  const left = await tabBalance(tabId);
  const shares = remainingShares(left, 3, 1)!; // the waiter tablet's figures (lib/data/staff.ts uses the same helper)
  expect(shares).toHaveLength(2);
  for (const [i, amount] of shares.entries()) {
    await expect(bill(one).locator("li", { hasText: `Payer ${i + 2}` })).toContainText(formatNaira(amount), { timeout: 20_000 });
  }
  await expect(bill(one).locator("li", { hasText: "Payer 3" })).toBeVisible();
  await expect(bill(one).getByText("Payer 1", { exact: true })).toHaveCount(0);
});

test("T-08 after the POS payments the guest sees All paid and the receipt", async () => {
  const amounts = remainingShares(await tabBalance(tabId), 3, 1)!;
  for (const [i, amount] of amounts.entries()) await payOnPos(tabId, amount, `E2E-POS-${i + 2}`);
  await expect(one.getByText(/All paid/)).toBeVisible({ timeout: 20_000 });
  await expect(one.getByText("E2E-POS-1")).toBeVisible();
  await expect(one.getByRole("button", { name: "Start a new order" })).toBeVisible();
});

test("Start my own tab: explains first, then new orders go on the guest's own bill", async () => {
  // A fresh shared tab for the table, with one order on it.
  await one.getByRole("button", { name: "Start a new order" }).click();
  await addButton(one, "Lagos Waters").click();
  await one.getByRole("button", { name: /View order/ }).click();
  await one.getByRole("button", { name: "Send order" }).click();
  await expect(one.getByText(/Your waiter will confirm it/)).toBeVisible();
  const shared = (await openSharedTab(TABLE))!.id;
  await waiterConfirms(shared);

  await billButton(one).click();
  await one.getByRole("button", { name: "Start my own tab instead" }).click();
  const dialog = one.getByRole("alertdialog");
  await expect(dialog).toContainText("stays on the table's tab");
  await dialog.getByRole("button", { name: /Stay on the table/ }).click();
  await expect(dialog).toHaveCount(0);

  await one.getByRole("button", { name: "Start my own tab instead" }).click();
  await one.getByRole("alertdialog").getByRole("button", { name: "Start my own tab" }).click();
  await expect(one.getByRole("heading", { name: "Your bill" })).toBeVisible({ timeout: 20_000 });
  await expect(bill(one).getByText("Lagos Waters")).toHaveCount(0); // earlier items stay on the table's tab
  expect(await tabBalance(shared)).toBeGreaterThan(0);
});
