import { expect, test } from "@playwright/test";

// Table QR layout at 360, 390 and 430 wide: nothing spills sideways and tap targets stay at least 40 px. The Figma draws
// small buttons (28 px and less); their tap areas reach past the drawn edge with an invisible ::after.

const TOKEN = "sample-table-12";

for (const screen of ["home", "menu", "drink"] as const) {
  test(`Layout fits the phone width: ${screen}`, async ({ page }) => {
    await page.goto(`/t/${TOKEN}`);
    await expect(page.getByText(/Cocktail of the Month/)).toBeVisible();
    if (screen === "menu") await page.getByRole("button", { name: /Cocktails, drinks and food/ }).click();
    if (screen === "drink") await page.getByRole("button", { name: /Pick a base, flavours and extras/ }).click();
    await page.waitForTimeout(400);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, "page is wider than the screen").toBeLessThanOrEqual(0);

    const small = await page.evaluate(() =>
      [...document.querySelectorAll("button")]
        .filter((b) => b.offsetParent !== null && !b.closest(".no-scrollbar"))
        .map((b) => {
          const r = b.getBoundingClientRect();
          // Include an invisible hit area (a ::before or ::after drawn past the button's edges).
          let h = r.height;
          for (const which of ["::before", "::after"]) {
            const st = getComputedStyle(b, which);
            if (st.content === "none" || st.position !== "absolute") continue;
            const top = parseFloat(st.top), bottom = parseFloat(st.bottom);
            h = Math.max(h, Number.isFinite(top) && Number.isFinite(bottom) ? r.height - top - bottom : r.height + 16);
          }
          return { label: b.getAttribute("aria-label") ?? b.textContent?.trim().slice(0, 30), h };
        })
        .filter((b) => b.h < 40),
    );
    expect(small, "buttons shorter than 40 px").toEqual([]);
  });
}
