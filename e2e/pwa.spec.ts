import { expect, test } from "@playwright/test";
import { db, resetTable, STAFF, tableId } from "./db";

// Lounge-only screens, installable screens (each with its own home-screen app) and taps made with no connection.

const NO_COOKIES = { storageState: { cookies: [], origins: [] } };

test("A guest's phone can't open the kiosk or staff screens, only its table", async ({ browser }) => {
  const ctx = await browser.newContext({ ...NO_COOKIES, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  for (const path of ["/kiosk", "/waiter", "/station/bar", "/station/kitchen", "/"]) {
    await page.goto(path);
    await expect(page.getByText("To order, scan the QR code on your table.")).toBeVisible();
    await expect(page.getByRole("button", { name: "1", exact: true })).toHaveCount(0); // no PIN keypad
  }
  expect((await ctx.request.post("/waiter", { data: "[]", headers: { "next-action": "x" } })).status()).toBe(403);
  await page.goto("/t/sample-table-05");
  await expect(page.getByText(/Table 5/).first()).toBeVisible();
  await ctx.close();
});

test("A lounge device is set up once with the setup code", async ({ browser }) => {
  const ctx = await browser.newContext(NO_COOKIES);
  const page = await ctx.newPage();
  await page.goto("/setup");
  await page.getByLabel("Setup code").fill("not-the-code");
  await page.getByRole("button", { name: "Set up this device" }).click();
  await expect(page.getByText("That code isn't right.")).toBeVisible();
  await page.getByLabel("Setup code").fill(process.env.DEVICE_SETUP_CODE!);
  await page.getByRole("button", { name: "Set up this device" }).click();
  await expect(page.getByRole("heading", { name: "This device is set up" })).toBeVisible();
  await page.getByRole("link", { name: /^Waiter/ }).click();
  await expect(page.getByText("To order, scan the QR code")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Tobi/ })).toBeVisible(); // the staff sign-in
  await ctx.close();
});

const SCREENS = [
  { path: "/kiosk", manifest: "kiosk", name: "Kiosk", display: "fullscreen" },
  { path: "/waiter", manifest: "waiter", name: "Waiter", display: "standalone" },
  { path: "/station/bar", manifest: "bar", name: "Bar", display: "standalone" },
  { path: "/station/kitchen", manifest: "kitchen", name: "Kitchen", display: "standalone" },
];

test("Each staff screen and the kiosk installs as its own app, opening on its own screen", async ({ page, request }) => {
  for (const s of SCREENS) {
    await page.goto(s.path);
    const href = await page.locator('link[rel="manifest"]').getAttribute("href");
    expect(href).toBe(`/manifests/${s.manifest}.webmanifest`);
    await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content", s.name);

    const res = await request.get(href!);
    expect(res.headers()["content-type"]).toContain("application/manifest+json");
    const m = await res.json();
    expect(m).toMatchObject({ id: s.path, start_url: s.path, scope: s.path, short_name: s.name, display: s.display });
    for (const icon of m.icons as { src: string }[]) expect((await request.get(icon.src)).ok(), icon.src).toBe(true);
  }
  await page.goto("/t/sample-table-05"); // guests aren't asked to install
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
});

test("A tap made with no connection waits, then goes through once the connection is back", async ({ page, context }) => {
  await resetTable(12);
  const { data: tab, error } = await db().rpc("staff_open_shared_tab", { p_staff_id: STAFF.chioma, p_table_id: await tableId(12) });
  if (error) throw error;
  const { data: item } = await db().from("menu_items").select("id").eq("name", "Heineken").limit(1).single();
  const placed = await db().rpc("place_order", { p: { channel: "waiter", tab_id: tab, staff_id: STAFF.chioma, lines: [{ menu_item_id: item!.id, quantity: 1 }] } });
  if (placed.error) throw placed.error;
  const lineStatus = async () => (await db().from("order_lines").select("status").eq("order_id", placed.data.order_id)).data![0].status;

  try {
    await page.goto("/station/bar");
    await page.getByRole("button", { name: /^Femi/ }).click();
    for (const d of "3333") await page.getByRole("button", { name: d, exact: true }).click();
    const ticket = page.locator("article", { hasText: "Table 12" }).filter({ hasText: "Heineken" });
    await expect(ticket).toBeVisible({ timeout: 20_000 });

    await context.setOffline(true);
    await expect(page.getByText("No connection. What you tap now will send as soon as it's back.")).toBeVisible({ timeout: 10_000 });
    await ticket.getByRole("button", { name: "Start" }).click();
    await page.waitForTimeout(3000);
    expect(await lineStatus()).toBe("sent"); // held on the tablet, not lost

    await context.setOffline(false);
    await expect(ticket.getByText("Preparing")).toBeVisible({ timeout: 20_000 });
    expect(await lineStatus()).toBe("preparing");
    await expect(page.getByText(/No connection/)).toHaveCount(0, { timeout: 10_000 });
  } finally {
    await context.setOffline(false);
    await resetTable(12);
  }
});
