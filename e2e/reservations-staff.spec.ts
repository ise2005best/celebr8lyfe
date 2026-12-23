import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { reservationsReady, resetTable } from "./db";

// Reservations (R-01…R-06), driven across three screens: Seyi books table 6 on the reservations screen (iPad), a
// guest's phone at table 6 sees it reserved, and Tobi (table 6's waiter) gets the alert and seats the party.

const TABLE = 6;
const TOKEN = "sample-table-06";
const NAME = "E2E Booking Party";
const IPAD = { viewport: { width: 1194, height: 834 }, hasTouch: true };

test.describe.configure({ mode: "serial" });

let contexts: BrowserContext[] = [];
let manager: Page;
let waiter: Page;
let guest: Page;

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

/** Lagos time 10 minutes from now, as the time input takes it: inside the tray's 15-minute Due now window. */
function soonInLagos(): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(Date.now() + 10 * 60 * 1000));
}

test.beforeAll(async ({ browser }) => {
  test.skip(!(await reservationsReady()), "Migrations 20261222000600/0700 and Seyi's staff row aren't on Supabase yet");
  await resetTable(TABLE);
  manager = await open(browser, IPAD);
  waiter = await open(browser, IPAD);
  // A guest's own phone: no lounge-device cookie.
  guest = await open(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, storageState: { cookies: [], origins: [] } });
});

test.afterAll(async () => {
  for (const ctx of contexts) await ctx.close();
  contexts = [];
  if (await reservationsReady()) await resetTable(TABLE);
});

test("R-01 only the reservation manager (or the manager) signs in to Reservations", async () => {
  await signIn(manager, "/reservations", "Seyi", "5555");
  await expect(manager.getByText("— Reservations")).toBeVisible();
  await expect(manager.getByRole("heading", { level: 1 })).toContainText("Tonight");
});

test("R-02 Seyi books table 6 for 30 minutes from now", async () => {
  await manager.getByRole("button", { name: "New booking" }).first().click();
  await manager.getByPlaceholder("Name on the booking").fill(NAME);
  await manager.locator('input[type="time"]').fill(soonInLagos());
  await manager.locator("button[aria-pressed]", { hasText: /^6\D/ }).click();
  await expect(manager.getByText(`Table ${TABLE} · Lounge`)).toBeVisible();
  await manager.getByRole("button", { name: `Book Table ${TABLE}` }).click();
  await expect(manager.getByText(`— Booking · Table ${TABLE}`)).toBeVisible();
  await expect(manager.getByRole("heading", { name: NAME })).toBeVisible();
  await expect(manager.getByText("Guests here?")).toBeVisible();
});

test("R-02 a second booking within 2 hours on the same table is refused", async () => {
  await manager.getByRole("button", { name: "New booking", exact: true }).first().click();
  await manager.getByPlaceholder("Name on the booking").fill("E2E Clash");
  await manager.locator('input[type="time"]').fill(soonInLagos());
  await manager.locator("button[aria-pressed]", { hasText: /^6\D/ }).click();
  await expect(manager.getByText(`Table ${TABLE} is taken at`)).toBeVisible();
  await expect(manager.getByRole("button", { name: `Book Table ${TABLE}` })).toBeDisabled();
  await manager.getByRole("button", { name: "Cancel", exact: true }).click();
});

test("R-06 the guest's phone at table 6 says it's reserved and takes no orders", async () => {
  await guest.goto(`/t/${TOKEN}`);
  await expect(guest.getByRole("heading", { name: "This table is reserved" })).toBeVisible();
  await expect(guest.getByText(/Nobody can order or open a tab here/)).toBeVisible();
  await expect(guest.getByRole("button", { name: /Menu|Order/i })).toHaveCount(0);
});

test("R-04 Tobi sees Reserved with the booking, gets the alert, and seats the party", async () => {
  await signIn(waiter, "/waiter", "Tobi", "1111");
  const card = waiter.getByRole("button", { name: new RegExp(`^Table ${TABLE}, reserved for ${NAME}`) });
  await expect(card).toBeVisible();
  await expect(card).toContainText("Reserved");
  await expect(waiter.getByLabel("Floor summary")).toContainText("reserved");
  // The tray's Reservations group (v2): the booking's news with Seen, and the party due soon with Seat guests.
  const news = waiter.locator("aside article", { hasText: new RegExp(`New booking[\\s\\S]*Table ${TABLE} ·`) });
  await expect(news).toBeVisible();
  await expect(news.getByRole("button", { name: "Seen" })).toBeVisible();
  const due = waiter.locator("aside article", { hasText: "Due now" }).filter({ hasText: `Table ${TABLE} ·` });
  await expect(due).toContainText(NAME);

  await due.getByRole("button", { name: "Seat guests" }).click();
  await expect(waiter.getByRole("button", { name: `Table ${TABLE}, Open` })).toBeVisible();
  await expect(news).toHaveCount(0);
  await expect(due).toHaveCount(0);
});

test("R-04 once seated, the QR opens up and the booking shows Arrived", async () => {
  await expect(guest.getByRole("heading", { name: "This table is reserved" })).toBeHidden({ timeout: 20_000 });
  await expect(manager.getByText("Arrived").first()).toBeVisible({ timeout: 20_000 });
});
