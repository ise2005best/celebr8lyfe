import { defineConfig } from "@playwright/test";

// End-to-end tests for the kiosk and table QR. They run against a running dev server (default http://localhost:3001)
// and the Supabase sample project in .env.local, using system Chrome. See docs/TESTING.md.
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3001";
const chrome = { browserName: "chromium" as const, channel: "chrome" };

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  globalSetup: "./e2e/global-setup.ts",
  use: { baseURL, storageState: "e2e/.auth/lounge.json", actionTimeout: 15_000, navigationTimeout: 45_000, trace: "retain-on-failure", screenshot: "only-on-failure" },
  webServer: { command: "yarn dev -p 3001", url: `${baseURL}/kiosk`, reuseExistingServer: true, timeout: 180_000 },
  projects: [
    { name: "kiosk-1080x1920", testMatch: /kiosk\.spec\.ts/, use: { ...chrome, viewport: { width: 1080, height: 1920 }, hasTouch: true } },
    { name: "kiosk-1440x2560", testMatch: /kiosk\.spec\.ts/, grep: /@both-sizes/, use: { ...chrome, viewport: { width: 1440, height: 2560 }, hasTouch: true } },
    { name: "kiosk-ipad-1024x1366", testMatch: /kiosk\.spec\.ts/, grep: /@both-sizes/, use: { ...chrome, viewport: { width: 1024, height: 1366 }, hasTouch: true } },
    { name: "phone-390x844", testMatch: /table.*\.spec\.ts/, use: { ...chrome, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
    { name: "phone-360x780", testMatch: /table-layout\.spec\.ts/, use: { ...chrome, viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true } },
    { name: "phone-430x932", testMatch: /table-layout\.spec\.ts/, use: { ...chrome, viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true } },
    { name: "ipad-1194x834", testMatch: /(staff|pwa)\.spec\.ts/, use: { ...chrome, viewport: { width: 1194, height: 834 }, hasTouch: true } },
  ],
});
