// Checks the service worker on a production build (it's off in dev): offline reload, a tap held across a reload,
// and the offline page. Uses table 12 and resets it. Run: yarn build && yarn start -p 3002, then
// node --experimental-strip-types scripts/check-service-worker.ts [http://localhost:3002]
process.loadEnvFile(".env.local");
import { chromium } from "@playwright/test";
import { signLoungeDevice } from "../lib/device-token.ts";
import { db, resetTable, STAFF, tableId } from "../e2e/db.ts";

const BASE = process.argv[2] ?? "http://localhost:3002";
const b = await chromium.launch({ channel: "chrome" });
const ctx = await b.newContext({ viewport: { width: 1194, height: 834 }, hasTouch: true });
await ctx.addCookies([{ name: "c8_lounge", value: signLoungeDevice("check"), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" }]);
const page = await ctx.newPage();

// 1. The worker installs and takes control.
await page.goto(`${BASE}/station/bar`);
await page.getByRole("button", { name: /^Femi/ }).click();
for (const d of "3333") await page.getByRole("button", { name: d, exact: true }).click();
await page.getByRole("button", { name: "Sign out" }).waitFor();
await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15_000 }).catch(async () => { await page.reload(); });
await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15_000 });
console.log("1. service worker in control");
await page.reload(); // caches the signed-in bar screen
await page.getByRole("button", { name: "Sign out" }).waitFor();
await page.waitForFunction(async () => ((await (await caches.open("c8-pages-v2")).match(location.href))?.text() ?? Promise.resolve("")).then((t) => t.includes("Sign out")), null, { timeout: 15_000 });

// 2. Reload with no connection: the last good bar screen, not the browser's error page.
await ctx.setOffline(true);
await page.reload();
await page.getByRole("button", { name: "Sign out" }).waitFor({ timeout: 10_000 });
await page.getByText(/No connection|Reconnecting/).waitFor({ timeout: 10_000 });
console.log("2. offline reload shows the cached bar screen");
await page.screenshot({ path: "test-results/sw-offline.png" });
await ctx.setOffline(false);

// 3. A tap made offline, then a reload before the connection returns: the worker sends it later.
await resetTable(12);
const { data: tab } = await db().rpc("staff_open_shared_tab", { p_staff_id: STAFF.chioma, p_table_id: await tableId(12) });
const { data: item } = await db().from("menu_items").select("id").eq("name", "Heineken").limit(1).single();
const { data: order } = await db().rpc("place_order", { p: { channel: "waiter", tab_id: tab, staff_id: STAFF.chioma, lines: [{ menu_item_id: item!.id, quantity: 1 }] } });
const status = async () => (await db().from("order_lines").select("status").eq("order_id", order.order_id)).data![0].status;
await page.reload();
const ticket = page.locator("article", { hasText: "Table 12" }).filter({ hasText: "Heineken" });
await ticket.waitFor({ timeout: 20_000 });
await ctx.setOffline(true);
await ticket.getByRole("button", { name: "Start" }).click();
await page.waitForTimeout(2000);
await page.reload(); // the tap's screen is gone; the worker holds it
await page.waitForTimeout(1500);
console.log("3a. after offline reload, line is:", await status());
await ctx.setOffline(false);
for (let i = 0; i < 40 && (await status()) !== "preparing"; i++) await new Promise((r) => setTimeout(r, 500));
console.log("3b. back online, line is:", await status());

// 4. A page never visited before, offline: the offline page.
await ctx.setOffline(true);
await page.goto(`${BASE}/setup?never-visited`).catch(() => {});
console.log("4. unvisited page offline shows:", (await page.locator("body").innerText()).split("\n").slice(0, 3).join(" / "));
await ctx.setOffline(false);
await b.close();
await resetTable(12);
