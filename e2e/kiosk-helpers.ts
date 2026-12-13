import { expect, type Page } from "@playwright/test";

/**
 * Types the guest's name at kiosk checkout. A returning guest's name fills in by itself and that step closes, so
 * reopen it if needed; retried because the lookup can land while we're typing.
 */
export async function fillKioskName(page: Page, name: string) {
  const box = page.getByPlaceholder("First name or nickname");
  const answered = page.getByRole("button", { name: /^Your name: .+\. Change$/ });
  await expect(async () => {
    if (await answered.isVisible()) await answered.click();
    await box.fill(name, { timeout: 1_000 });
    await expect(box).toHaveValue(name, { timeout: 500 });
  }).toPass({ timeout: 10_000 });
}
