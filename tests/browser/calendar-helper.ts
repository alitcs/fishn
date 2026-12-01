import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

export async function requestableDate(page: Page) {
  await expect(page.locator("#calendar-title")).toBeVisible();
  const dates = page.getByRole("button", { name: /request only/ });
  // The current month has no future dates on its last day.
  if (await dates.count() === 0) {
    await page.getByRole("button", { name: "Next month", exact: true }).click();
  }
  await expect(dates.first()).toBeEnabled();
  return dates.first();
}
