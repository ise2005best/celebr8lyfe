import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { formatNaira, tableCharges } from "../lib/money";
import { finishTestKioskOrders, hasAlertType, markNamedTestGuestsSample, markTestGuestsSample, openSharedTab, resetTable, tabBalance } from "./db";
import { kioskCheckout } from "./kiosk-helpers";

// Waiter tablet (W-01…W-08) and bar and kitchen screens (B-01…B-03), driven together with a guest's phone at
// table 12 (Chioma's table). Tablets are iPad Pro 11" landscape (1194 × 834).

const TABLE = 12;
const TOKEN = "sample-table-12";
const GUEST = { digits: "08000000903", e164: "+2348000000903", name: "Tester Three" };
/** The kiosk asks for a name only (22 Dec): this guest is found by name for the cleanup. */
const KIOSK_NAME = "Kiosk Tester Staff";
const IPAD = { viewport: { width: 1194, height: 834 }, hasTouch: true };

test.describe.configure({ mode: "serial" });

let contexts: BrowserContext[] = [];
let guest: Page;
let waiter: Page;
let bar: Page;
let kitchen: Page;

async function open(browser: Browser, options: Parameters<Browser["newContext"]>[0]) {
  const ctx = await browser.newContext(options);
  contexts.push(ctx);
  return ctx.newPage();
}

async function signIn(page: Page, path: string, name: string, pin: string) {
  await page.goto(path);
  await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  for (const d of pin) await page.getByRole("button", { name: d, exact: true }).click();
}

const ticket = (page: Page, item: string) => page.locator("article", { hasText: `Table ${TABLE}` }).filter({ hasText: item });
const alertCard = (page: Page, title: RegExp) => page.locator("aside article", { hasText: title });
/** The table page (v2, 22 Dec) opens in place of the floor, beside the alert tray. */
const tablePage = (page: Page) => page.locator("main").filter({ has: page.getByRole("heading", { name: `Table ${TABLE}`, exact: true }) });
const back = (page: Page) => page.locator("main").getByRole("button", { name: "Back", exact: true }).first().click();
const POS_REF = "From the slip, e.g. 004822";
/** A line's ••• menu, then one of its items. */
async function lineMenu(page: Page, item: string, action: string) {
  await tablePage(page).getByRole("button", { name: `More for ${item}` }).first().click();
  await page.getByRole("menuitem", { name: action }).click();
}

test.beforeAll(async ({ browser }) => {
  await resetTable(TABLE);
  guest = await open(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  waiter = await open(browser, IPAD);
  bar = await open(browser, IPAD);
  kitchen = await open(browser, IPAD);
});

test.afterAll(async () => {
  for (const ctx of contexts) await ctx.close();
  contexts = [];
  await resetTable(TABLE);
  await markTestGuestsSample([GUEST.e164]);
  await finishTestKioskOrders([GUEST.e164], [KIOSK_NAME]);
  await markNamedTestGuestsSample([KIOSK_NAME]);
});

test("Staff sign in with a PIN; a wrong PIN is refused", async () => {
  await signIn(waiter, "/waiter", "Chioma", "1234");
  await expect(waiter.getByText("Invalid PIN. Try again.")).toBeVisible();
  for (const d of "2222") await waiter.getByRole("button", { name: d, exact: true }).click();
  await expect(waiter.getByRole("heading", { name: "Alerts" })).toBeVisible();
  await expect(waiter.getByLabel("Serving")).toHaveText("Chioma");
  await expect(waiter.getByRole("button", { name: "My tables" })).toHaveAttribute("aria-pressed", "true");

  await signIn(bar, "/station/bar", "Femi", "3333");
  await expect(bar.getByRole("heading", { name: "Bar" })).toBeVisible();
  await signIn(kitchen, "/station/kitchen", "Bisi", "4444");
  await expect(kitchen.getByRole("heading", { name: "Kitchen" })).toBeVisible();
});

test("Each staff screen keeps its own sign-in: the bar signing in on the waiter's browser doesn't sign the waiter out", async () => {
  const other = await waiter.context().newPage();
  await signIn(other, "/station/bar", "Femi", "3333");
  await expect(other.getByRole("heading", { name: "Bar" })).toBeVisible();
  await waiter.reload();
  await expect(waiter.getByRole("heading", { name: "Alerts" })).toBeVisible();
  await other.getByRole("button", { name: "Sign out" }).click();
  await expect(other.getByText("Femi")).toBeVisible(); // back on the sign-in list
  await waiter.reload();
  await expect(waiter.getByRole("heading", { name: "Alerts" })).toBeVisible(); // signing out the bar leaves the waiter in
  await other.close();
});

test("W-01 the floor shows tables by status; Chioma's table 12 is free", async () => {
  const tile = waiter.getByRole("button", { name: `Table ${TABLE}, Free` });
  await expect(tile).toBeVisible();
  await expect(tile).toContainText("Free");
  await expect(tile).toContainText("No tabs open");
  await expect(waiter.getByLabel("Floor summary")).toContainText("tables open");
});

test("W-02 a guest's first order alerts the waiter, who confirms it; the guest sees it sent", async () => {
  await guest.goto(`/t/${TOKEN}`);
  await guest.getByRole("button", { name: /Cocktails, drinks and food/ }).click();
  await guest.getByRole("button", { name: "Add Negroni", exact: true }).first().click();
  await guest.getByRole("button", { name: "Add Beef Suya", exact: true }).first().click();
  await guest.getByRole("button", { name: /View order/ }).click();
  await guest.locator('input[type="tel"]').fill(GUEST.digits);
  await guest.getByPlaceholder("First name or nickname").fill(GUEST.name);
  await guest.getByRole("button", { name: /Shared tab/ }).click();
  await guest.getByRole("button", { name: /Join and send order/ }).click();
  await expect(guest.getByRole("heading", { name: "Waiting for confirmation" })).toBeVisible();

  const card = alertCard(waiter, new RegExp(`First order waiting[\\s\\S]*Table ${TABLE}\\b`));
  await expect(card).toBeVisible({ timeout: 20_000 });
  await expect(waiter.getByRole("button", { name: `Table ${TABLE}, Open` })).toContainText("Confirm first order");
  await card.getByRole("button", { name: "Review order" }).click();
  const panel = tablePage(waiter);
  await expect(panel.getByText("First order is waiting for you")).toBeVisible();
  await expect(panel.locator("li", { hasText: "Negroni" }).getByText("Waiting for you")).toBeVisible();
  await panel.getByRole("button", { name: "Confirm order" }).click();
  await expect(panel.getByText(/is waiting for you/)).toHaveCount(0, { timeout: 20_000 });
  await back(waiter);
  await expect(card).toHaveCount(0);

  // Confirmed: the guest's waiting page moves on to the menu by itself.
  await expect(guest.getByRole("heading", { name: "Menu" })).toBeVisible({ timeout: 20_000 });
  await guest.getByRole("button", { name: /live bill/ }).click();
  await expect(guest.getByText("Confirmed by waiter").first()).toBeVisible({ timeout: 20_000 });
});

test("B-01/B-02 drinks go to the bar and food to the kitchen, each with only its own items", async () => {
  await expect(ticket(bar, "Negroni")).toBeVisible({ timeout: 20_000 });
  await expect(ticket(bar, "Negroni")).not.toContainText("Beef Suya");
  await expect(ticket(kitchen, "Beef Suya")).toBeVisible({ timeout: 20_000 });
  await expect(ticket(kitchen, "Beef Suya")).not.toContainText("Negroni");
});

test("B-03 Start shows Preparing to the guest and tells the waiter; Ready alerts the waiter, who serves it", async () => {
  const t = ticket(bar, "Negroni");
  await expect(t.getByText("New", { exact: true })).toBeVisible(); // marked New until someone starts it
  await t.getByRole("button", { name: "Start" }).click();
  await expect(t.getByText("Preparing")).toBeVisible({ timeout: 20_000 });
  await expect(t.getByText("New", { exact: true })).toHaveCount(0);
  await expect(guest.locator("li", { hasText: "Negroni" }).getByText("Being prepared")).toBeVisible({ timeout: 20_000 });

  const preparing = alertCard(waiter, new RegExp(`Being prepared[\\s\\S]*Table ${TABLE}\\b`));
  const prepAlerts = await hasAlertType("preparing"); // migration 20261210000700
  if (prepAlerts) {
    await expect(preparing).toBeVisible({ timeout: 20_000 });
    await expect(preparing).toContainText("Bar started 1 × Negroni");
  }

  await t.getByRole("button", { name: "Ready" }).click();
  await expect(t).toHaveCount(0, { timeout: 20_000 }); // the ticket leaves the bar
  if (prepAlerts) await expect(preparing).toHaveCount(0, { timeout: 20_000 }); // Ready to serve takes over

  const ready = alertCard(waiter, new RegExp(`Ready to serve[\\s\\S]*Table ${TABLE}\\b`));
  await expect(ready).toBeVisible({ timeout: 20_000 });
  await expect(ready).toContainText("drinks ready");
  await ready.getByRole("button", { name: "Served" }).click();
  await expect(ready).toHaveCount(0, { timeout: 20_000 });
  await expect(guest.locator("li", { hasText: "Negroni" }).getByText("Served")).toBeVisible({ timeout: 20_000 });

  // Kitchen's turn: food ready, served from the table panel.
  await ticket(kitchen, "Beef Suya").getByRole("button", { name: "Ready" }).click();
  await expect(ticket(kitchen, "Beef Suya")).toHaveCount(0, { timeout: 20_000 });
  await waiter.getByRole("button", { name: new RegExp(`^Table ${TABLE},`) }).click();
  const panel = tablePage(waiter);
  const suya = panel.locator("li", { hasText: "Beef Suya" });
  await expect(alertCard(waiter, new RegExp(`Ready to serve[\\s\\S]*Table ${TABLE}\\b`)).filter({ hasText: "food ready" })).toBeVisible({ timeout: 20_000 });
  await expect(panel.getByText("Beef Suya is ready in the kitchen")).toBeVisible({ timeout: 20_000 });
  await lineMenu(waiter, "Beef Suya", "Mark served");
  await expect(suya.getByText("Served", { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(panel.getByText("Beef Suya is ready in the kitchen")).toHaveCount(0);
  // Served on the table page clears the alert too, the same as Served on the alert.
  await expect(alertCard(waiter, new RegExp(`Ready to serve[\\s\\S]*Table ${TABLE}\\b`)).filter({ hasText: "food ready" })).toHaveCount(0, { timeout: 20_000 });
});

test("W-02a a guest's later order goes straight to the bar and alerts the waiter until they tap Got it", async () => {
  await back(waiter);
  await guest.keyboard.press("Escape"); // close the bill, back to the menu
  await guest.getByRole("button", { name: "Add Chapman", exact: true }).first().click();
  await guest.getByRole("button", { name: /View order/ }).click();
  await guest.getByRole("button", { name: "Send order" }).click();
  await expect(ticket(bar, "Chapman")).toBeVisible({ timeout: 20_000 }); // no waiter confirmation after the first order

  const card = alertCard(waiter, new RegExp(`New order[\\s\\S]*Table ${TABLE}\\b`));
  await expect(card).toBeVisible({ timeout: 20_000 });
  await expect(card).toContainText(`${GUEST.name} added 1 × Chapman`);
  await expect(waiter.getByRole("button", { name: new RegExp(`^Table ${TABLE},`) })).toContainText("New order");
  await card.getByRole("button", { name: "Got it" }).click();
  await expect(card).toHaveCount(0, { timeout: 20_000 });
  // Back to the guest's live bill: the added Chapman is on it, and the next tests read the bill from here.
  await guest.getByRole("button", { name: /live bill/ }).click();
  await expect(guest.locator("li", { hasText: "Chapman" }).first()).toBeVisible({ timeout: 20_000 });
  await waiter.getByRole("button", { name: new RegExp(`^Table ${TABLE},`) }).click();
});

test("W-08 a void waits for the manager's PIN; then the item leaves the bill", async () => {
  const panel = tablePage(waiter);
  const martini = panel.locator("li", { hasText: "Negroni" });
  await lineMenu(waiter, "Negroni", "Request void");
  const ask = waiter.getByRole("dialog", { name: "Remove an item" });
  await ask.getByRole("button", { name: "Wrong item" }).click();
  await ask.getByRole("button", { name: "Send to manager" }).click();
  await expect(ask).toHaveCount(0, { timeout: 20_000 });
  await expect(martini.getByText("Void requested")).toBeVisible({ timeout: 20_000 });
  await back(waiter);

  const card = alertCard(waiter, /Void to approve/).filter({ hasText: "Negroni" });
  await expect(card).toBeVisible({ timeout: 20_000 });
  await card.getByRole("button", { name: "Approve (PIN)" }).click();
  for (const d of "1111") await waiter.getByRole("dialog", { name: "Approve void" }).getByRole("button", { name: d, exact: true }).click();
  await expect(waiter.getByText("That PIN didn't match. Try again.")).toBeVisible(); // a waiter's PIN is not a manager's
  for (const d of "9999") await waiter.getByRole("dialog", { name: "Approve void" }).getByRole("button", { name: d, exact: true }).click();
  await expect(card).toHaveCount(0, { timeout: 20_000 });

  await expect(guest.locator("li", { hasText: "Negroni" }).getByText("Voided")).toBeVisible({ timeout: 20_000 });
  const tab = (await openSharedTab(TABLE))!.id;
  expect(await tabBalance(tab)).toBe(tableCharges(19_000_00 + 10_000_00).totalKobo);
});

test("W-05 the waiter orders for the table; it goes straight to the bar", async () => {
  await waiter.getByRole("button", { name: new RegExp(`^Table ${TABLE},`) }).click();
  await tablePage(waiter).getByRole("button", { name: "Order for a guest" }).click();
  const pad = waiter.locator("main");
  await expect(pad.getByRole("heading", { name: "Order for a guest" })).toBeVisible();
  await pad.getByRole("button", { name: "Tequila Cocktails", exact: true }).click();
  await pad.getByRole("button", { name: "Add Jungle Bird" }).click();
  await pad.getByRole("button", { name: "Shots", exact: true }).click();
  await pad.getByRole("button", { name: "Add B52" }).click();
  await expect(pad.getByText("Subtotal").locator("..")).toContainText("₦38,000");
  await pad.getByRole("button", { name: "Send to bar", exact: true }).click();
  await expect(tablePage(waiter).locator("li", { hasText: "Jungle Bird" })).toContainText("Waiter", { timeout: 20_000 });
  await expect(ticket(bar, "Jungle Bird")).toBeVisible({ timeout: 20_000 });
});

test("W-08 once sent, an item the bar hasn't started still needs a manager-approved void", async () => {
  const panel = tablePage(waiter);
  const shot = panel.locator("li", { hasText: "B52" });
  await expect(shot.getByRole("button", { name: "Remove" })).toHaveCount(0);
  await lineMenu(waiter, "B52", "Request void");
  const ask = waiter.getByRole("dialog", { name: "Remove an item" });
  await ask.getByRole("button", { name: "Ordered twice" }).click();
  await ask.getByRole("button", { name: "Send to manager" }).click();
  await expect(shot.getByText("Void requested")).toBeVisible({ timeout: 20_000 });
  await expect(ticket(bar, "Jungle Bird")).toContainText("B52"); // still on the bar screen until approved
  await back(waiter);

  const card = alertCard(waiter, /Void to approve/).filter({ hasText: "B52" });
  await card.getByRole("button", { name: "Approve (PIN)" }).click();
  for (const d of "9999") await waiter.getByRole("dialog", { name: "Approve void" }).getByRole("button", { name: d, exact: true }).click();
  await expect(card).toHaveCount(0, { timeout: 20_000 });
  await expect(ticket(bar, "Jungle Bird")).not.toContainText("B52", { timeout: 20_000 });
  await expect(guest.locator("li", { hasText: "B52" }).getByText("Voided")).toBeVisible({ timeout: 20_000 });
  await ticket(bar, "Jungle Bird").getByRole("button", { name: "Ready" }).click();
  await waiter.getByRole("button", { name: new RegExp(`^Table ${TABLE},`) }).click();
});

test("W-06 the waiter takes payment on the POS with its reference; the table frees at zero", async () => {
  const panel = tablePage(waiter);
  const tab = (await openSharedTab(TABLE))!.id;
  const balance = await tabBalance(tab);
  expect(balance).toBe(tableCharges(19_000_00 + 10_000_00 + 23_000_00).totalKobo);

  // Nothing is paid until everything is served: the guest's Chapman is still at the bar, the Jungle Bird is ready.
  await expect(panel.getByRole("button", { name: "Take payment" })).toBeDisabled();
  await expect(panel.getByText(/Payment opens once everything is served\. \d+ items? still to serve\./)).toBeVisible();
  await ticket(bar, "Chapman").getByRole("button", { name: "Ready" }).click();
  await expect(panel.getByText(/^(Jungle Bird and Chapman|Chapman and Jungle Bird) are ready at the bar$/)).toBeVisible({ timeout: 20_000 });
  await panel.getByRole("button", { name: "Served", exact: true }).click();
  await expect(panel.getByRole("button", { name: "Take payment" })).toBeEnabled({ timeout: 20_000 });

  await panel.getByRole("button", { name: "Take payment" }).click();
  const pay = waiter.locator("main").filter({ has: waiter.getByRole("heading", { name: "Take payment" }) });
  await expect(pay.getByText(formatNaira(balance)).first()).toBeVisible();
  await expect(pay.getByRole("button", { name: "Paid", exact: true })).toBeDisabled(); // needs the POS reference
  // Paid in two parts, each on its own POS slip.
  const firstKobo = Math.floor(balance / 200) * 100;
  await pay.getByRole("button", { name: "Take another amount" }).click();
  for (const d of String(firstKobo / 100)) await pay.getByRole("button", { name: d, exact: true }).click();
  await expect(pay.getByText(formatNaira(firstKobo)).first()).toBeVisible();
  await pay.getByPlaceholder(POS_REF).fill("E2E-WAITER-1");
  await pay.getByRole("button", { name: "Paid", exact: true }).click();
  await expect(pay).toHaveCount(0, { timeout: 20_000 }); // back on the table page

  // The second part can't reuse the first slip's reference (spaces and case don't matter).
  await panel.getByRole("button", { name: "Take payment" }).click();
  await expect(pay.getByText(formatNaira(balance - firstKobo)).first()).toBeVisible({ timeout: 20_000 });
  await pay.getByPlaceholder(POS_REF).fill("e2e-waiter- 1");
  await expect(pay.getByText(/already on this bill/)).toBeVisible();
  await expect(pay.getByRole("button", { name: "Paid", exact: true })).toBeDisabled();
  await pay.getByPlaceholder(POS_REF).fill("E2E-WAITER-2");
  await pay.getByRole("button", { name: "Paid", exact: true }).click();
  await expect(pay).toHaveCount(0, { timeout: 20_000 });

  await expect(panel.getByText("This table is free.")).toBeVisible({ timeout: 20_000 });
  await back(waiter);
  await expect(waiter.getByRole("button", { name: `Table ${TABLE}, Free` })).toBeVisible({ timeout: 20_000 });
  await expect(guest.getByRole("heading", { name: /^Thank you/ })).toBeVisible({ timeout: 20_000 });
  await expect(guest.getByText("Bill 2 · Paid by card")).toBeVisible();
  await expect(guest.getByText(/E2E-WAITER/)).toHaveCount(0); // POS references are for staff only
});

test("W-07 a pay-at-the-bar kiosk order shows Unpaid at the bar until it is paid on the POS", async ({ browser }) => {
  const kiosk = await open(browser, { viewport: { width: 1080, height: 1920 }, hasTouch: true });
  await kiosk.goto("/kiosk");
  await kiosk.getByRole("button", { name: /Order Now/ }).click();
  await kiosk.getByRole("button", { name: "Add Jungle Bird" }).click();
  await kioskCheckout(kiosk, KIOSK_NAME);
  await kiosk.getByRole("button", { name: "Pay at the bar", exact: true }).click();
  await kiosk.getByRole("dialog", { name: "Pay at the bar?" }).getByRole("button", { name: "Send to the bar" }).click();
  const number = (await kiosk.getByText(/^#\d+$/).first().textContent())!.trim();

  const t = bar.locator("article", { hasText: number }).filter({ hasText: "Kiosk · at the bar" });
  await expect(t).toBeVisible({ timeout: 20_000 });
  await expect(t).toContainText("Unpaid · ₦23,000");
  await expect(alertCard(waiter, /Pay at the bar/).filter({ hasText: `Kiosk ${number}` })).toBeVisible({ timeout: 20_000 });
  // The waiter's Unpaid Kiosk page lists it too; tapping it opens Take payment.
  await waiter.getByRole("button", { name: /^Unpaid Kiosk/ }).first().click();
  const unpaid = waiter.getByRole("button", { name: `Take payment for kiosk order ${number.slice(1)}` });
  await expect(unpaid).toContainText("₦23,000");
  await expect(unpaid).toContainText("Jungle Bird");
  await expect(unpaid).toContainText("Sent to the bar");
  await waiter.getByRole("button", { name: /^Tables/ }).first().click();

  await t.getByRole("button", { name: "Paid on POS" }).click();
  const dialog = bar.getByRole("dialog", { name: `Kiosk ${number}` });
  await expect(dialog).toContainText("₦23,000");
  await dialog.getByPlaceholder(POS_REF).fill("E2E-BAR-1");
  await dialog.getByRole("button", { name: "Paid", exact: true }).click();
  await expect(t).not.toContainText("Unpaid", { timeout: 20_000 });
  await expect(alertCard(waiter, /Pay at the bar/).filter({ hasText: `Kiosk ${number}` })).toHaveCount(0, { timeout: 20_000 });

  // Made, then collected at the bar.
  await t.getByRole("button", { name: "Ready" }).click();
  const pickup = bar.getByRole("group", { name: `Order ${number}` });
  await expect(pickup).toBeVisible({ timeout: 20_000 });
  await pickup.getByRole("button", { name: "Collected" }).click();
  await expect(pickup).toHaveCount(0, { timeout: 20_000 });
});

test("Any waiter can serve a kiosk order: every waiter sees it, and whoever acts clears it on every screen", async ({ browser }) => {
  // A second waiter (Tobi, tables 1–6) beside Chioma: kiosk orders belong to no table, so both get them.
  const tobi = await open(browser, IPAD);
  await signIn(tobi, "/waiter", "Tobi", "1111");
  await expect(tobi.getByRole("heading", { name: "Alerts" })).toBeVisible();

  const kiosk = await open(browser, { viewport: { width: 1080, height: 1920 }, hasTouch: true });
  await kiosk.goto("/kiosk");
  await kiosk.getByRole("button", { name: /Order Now/ }).click();
  await kiosk.getByRole("button", { name: "Add Beef Suya" }).click();
  await kioskCheckout(kiosk, KIOSK_NAME);
  await kiosk.getByRole("button", { name: "Pay at the bar", exact: true }).click();
  await kiosk.getByRole("dialog", { name: "Pay at the bar?" }).getByRole("button", { name: "Send to the bar" }).click();
  const number = (await kiosk.getByText(/^#\d+$/).first().textContent())!.trim();
  const kioskCard = (page: Page, title: RegExp) => alertCard(page, title).filter({ hasText: `Kiosk ${number}` });

  // Pay at the bar: both waiters are told; Tobi takes the payment, and it clears for Chioma and the bar too.
  await expect(kioskCard(waiter, /Pay at the bar/)).toBeVisible({ timeout: 20_000 });
  await expect(kioskCard(tobi, /Pay at the bar/)).toBeVisible({ timeout: 20_000 });
  const barTicket = bar.locator("article", { hasText: number }).filter({ hasText: "Kiosk · at the bar" });
  await kioskCard(tobi, /Pay at the bar/).getByRole("button", { name: "Mark paid" }).click();
  const pay = tobi.getByRole("dialog", { name: `Kiosk ${number}` });
  await pay.getByPlaceholder(POS_REF).fill("E2E-TOBI-1");
  await pay.getByRole("button", { name: "Paid", exact: true }).click();
  await expect(kioskCard(waiter, /Pay at the bar/)).toHaveCount(0, { timeout: 20_000 });
  await expect(kioskCard(tobi, /Pay at the bar/)).toHaveCount(0, { timeout: 20_000 });
  await expect(barTicket).toHaveCount(0); // food only: nothing of it is the bar's

  // The kitchen marks it ready: both waiters get "Ready to serve". Tobi serves it; Chioma's alert and the kitchen's
  // ticket go without a reload.
  const kitchenTicket = kitchen.locator("article", { hasText: number }).filter({ hasText: "Beef Suya" });
  await expect(kitchenTicket).toBeVisible({ timeout: 20_000 });
  await kitchenTicket.getByRole("button", { name: "Ready" }).click();
  await expect(kitchenTicket).toHaveCount(0, { timeout: 20_000 });
  await expect(kioskCard(waiter, /Ready to serve/)).toBeVisible({ timeout: 20_000 });
  await expect(kioskCard(tobi, /Ready to serve/)).toBeVisible({ timeout: 20_000 });
  await kioskCard(tobi, /Ready to serve/).getByRole("button", { name: "Served" }).click();
  await expect(kioskCard(tobi, /Ready to serve/)).toHaveCount(0, { timeout: 20_000 });
  await expect(kioskCard(waiter, /Ready to serve/)).toHaveCount(0, { timeout: 20_000 });
});

test("Layout: the waiter floor and alert tray fit both iPad sizes and orientations", async () => {
  for (const size of [
    { width: 1194, height: 834 },
    { width: 834, height: 1194 },
    { width: 1366, height: 1024 },
    { width: 1024, height: 1366 },
  ]) {
    await waiter.setViewportSize(size);
    await expect(waiter.getByRole("heading", { name: "Alerts" })).toBeVisible();
    // Landscape keeps the floor and alerts side by side, with the pages as header tabs; portrait has the rail.
    const landscape = size.width > size.height;
    await expect(waiter.getByRole("navigation", { name: "Waiter pages" }).getByRole("button", { name: /^Stock/ })).toBeVisible();
    await expect(waiter.locator("header nav")).toBeVisible({ visible: landscape });
    const overflow = await waiter.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `sideways scroll at ${size.width}×${size.height}`).toBeLessThanOrEqual(0);
  }
});
