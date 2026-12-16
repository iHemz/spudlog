import { expect, test } from "@playwright/test";

// Every cost screen fits the screen width: wide tables scroll inside their own box.
const PAGES = ["/demo/costs", "/demo/costs/report", "/dev/costs", "/dev/cost-dashboard", "/dev/afe", "/demo/reports/2026-12-14", "/dev/tubulars", "/dev/tubulars/stock", "/dev/tubulars/tally?id=00000000-0000-4000-c000-000000000001", "/dev/tubulars/needs", "/demo/tubulars"];

for (const path of PAGES) {
  test(`${path} fits the screen`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
    await expect(page.locator("main h1, main h2, main table").first()).toBeVisible();
    // Against the device's width: a phone widens the layout (and zooms out) to fit content that overflows.
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize()!.width);
  });
}
