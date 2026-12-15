import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/dev/cost-dashboard");
});

test("the cost dashboard shows spend against the AFE with flags", async ({ page }) => {
  const d = page.getByTestId("dashboard");
  const summary = d.getByRole("region", { name: "Cost summary" });
  await expect(summary).toContainText("₦462,500,000"); // $300k at ₦1,500 + ₦2.5m + ₦10m
  await expect(summary).toContainText("₦113,900,000");

  const flags = d.getByRole("region", { name: "Flags" });
  await expect(flags).toContainText("Mud: 96% of budget spent, past the 90% warning level.");
  await expect(flags).toContainText("Security and community: ₦2,000,000 spent with no budget on the AFE.");
  await expect(flags).toContainText("Ticket check: 3 problems");

  await expect(d.getByRole("row").filter({ hasText: /^Mud/ })).toContainText("Near budget");
  await expect(d.getByRole("row").filter({ hasText: /^Rig/ })).toContainText("On budget");
  // The chart's numbers are in a table too.
  await d.getByText("The numbers, by day").click();
  await expect(d.getByRole("row").filter({ hasText: "5 Dec 2026" })).toContainText("₦113,900,000");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test("the ticket check finds wrong rates, unsupported days and double counting", async ({ page }) => {
  const c = page.getByTestId("check");
  await expect(c.getByRole("region", { name: "Check summary" })).toContainText("3 problems, 0 warnings");
  await expect(c.getByRole("listitem").filter({ hasText: "Counted twice" })).toContainText("1 Dec 2026");
  await expect(c.getByRole("listitem").filter({ hasText: "Wrong rate" })).toContainText("Charged $19,000; the contract's day rate is $18,000.");
  await expect(c.getByRole("listitem").filter({ hasText: "Not supported by the DDR" })).toContainText(
    "Billed 24 h at the day rate; the DDR shows 20 h operating, 4 h NPT; 4 h was NPT caused by Atlas Rig Services, at zero rate.",
  );
  await expect(c.getByRole("button", { name: "Remove the filled lines" })).toBeVisible();
});
