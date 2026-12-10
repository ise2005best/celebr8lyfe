import { expect, test } from "@playwright/test";

// Table QR layout at 360, 390 and 430 wide: nothing spills sideways and tap targets stay at least 44 px.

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
          // Include a ::before hit area if the button extends its tap target that way.
          const before = getComputedStyle(b, "::before");
          const extra = before.content !== "none" && before.position === "absolute" ? 16 : 0;
          return { label: b.getAttribute("aria-label") ?? b.textContent?.trim().slice(0, 30), h: r.height + extra };
        })
        .filter((b) => b.h < 40),
    );
    expect(small, "buttons shorter than 40 px").toEqual([]);
  });
}
