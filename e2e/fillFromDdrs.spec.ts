import { expect, test } from "@playwright/test";

test("Fill from DDRs charges each report day on the rig contract", async ({ page }) => {
  await page.goto("/dev/costs");
  const fill = page.getByTestId("fill");
  const summary = fill.getByRole("region", { name: "Fill summary" });
  // 1 Dec is on the rig's own ticket, so it isn't filled: the ticket's $18,000 stands instead.
  await expect(summary).toContainText("13 new, 0 to update, 0 already filled, 1 billed from the vendor's ticket");
  await expect(summary).toContainText("$225,188");
  await expect(fill.getByRole("row").filter({ hasText: /^\s*1 Dec 2026/ })).toContainText("Vendor ticket");

  // 4 Dec: 4 h of the rig's own BOP failure isn't charged; the other 20 h are.
  const day = fill.getByRole("row").filter({ hasText: /^\s*4 Dec 2026/ });
  await expect(day).toContainText("Day rate 20 h: $15,000");
  await expect(day).toContainText("4 h");
  await expect(day).toContainText("New");
  // 9 Dec: waiting on another vendor's barite is charged at the rig's standby rate.
  await expect(fill.getByRole("row").filter({ hasText: /^\s*9 Dec 2026/ })).toContainText("Standby 5 h: $3,125");

  await fill.getByLabel("From").fill("2026-12-10");
  await expect(summary).toContainText("5 new");
  await expect(fill.getByRole("button", { name: "Fill costs" })).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});
