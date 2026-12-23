import { expect, type Page } from "@playwright/test";

/** Types the guest's name at kiosk checkout (v2, 22 Dec: the only question asked). */
export async function fillKioskName(page: Page, name: string) {
  const box = page.getByRole("textbox", { name: "Your name" });
  await box.fill(name);
  await expect(box).toHaveValue(name);
}

/** From a page with the order bar: Checkout, the name, then Continue to payment. */
export async function kioskCheckout(page: Page, name: string) {
  await page.getByRole("button", { name: "Checkout", exact: true }).click();
  await fillKioskName(page, name);
  await page.getByRole("button", { name: "Continue to payment" }).click();
}
