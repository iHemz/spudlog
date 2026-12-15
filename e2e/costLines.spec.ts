import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/dev/costs");
});

test("cost lines filter, total in naira, and a contract fills the rate", async ({ page }) => {
  const lines = page.getByTestId("lines");
  const total = lines.getByRole("region", { name: "Total" });
  // $18,000 at ₦1,500 + ₦2.4m
  await expect(total).toContainText("₦29,400,000");
  await lines.getByLabel("Status").selectOption("committed");
  await expect(total).toContainText("1 of 2 cost lines");
  await expect(total).toContainText("₦2,400,000");

  await lines.getByRole("button", { name: "+ Add cost" }).click();
  const form = lines.getByRole("region", { name: "New cost" });
  await form.getByLabel("Date", { exact: true }).fill("2026-12-03");
  await form.getByLabel("Vendor").selectOption({ label: "Atlas Rig Services" });
  // The vendor's only contract is picked, with its day rate.
  await expect(form.getByLabel("Contract")).toHaveValue("00000000-0000-4000-8000-0000000000c1");
  await expect(form.getByLabel("Rate", { exact: true })).toHaveValue("18000");
  await form.getByLabel("Charge").selectOption("standby");
  await form.getByLabel("Quantity").fill("0.5");
  await expect(form).toContainText("Amount: $7,500");

  await form.getByLabel("Date", { exact: true }).fill("2026-11-01");
  await form.getByRole("button", { name: "Save cost" }).click();
  await expect(form.getByRole("alert")).toContainText("The contract doesn't cover 2026-11-01.");
});

test("a vendor statement is checked against the contract before saving", async ({ page }) => {
  const imp = page.getByTestId("import");
  await imp.getByLabel("Check against contract").selectOption({ label: "Rig 12, land rig (USD)" });
  await imp
    .getByLabel("Pasted statement")
    .fill("Date\tTicket\tItem\tQty\tRate\n01/12/2026\tATL-0412\tday\t1\t18000\n02/12/2026\tATL-0413\tstandby\t0.5\t15000\n03/12/2026\tATL-0414\tcrane\t1\t500");
  await imp.getByRole("button", { name: "Check statement" }).click();

  const checked = imp.getByRole("region", { name: "Checked statement" });
  await expect(checked).toContainText("1 line ready, $7,500");
  await expect(checked).toContainText("1 already recorded, skipped");
  await expect(checked.getByRole("alert")).toContainText('Row 4: the contract has no "crane" rate.');
  await expect(checked.getByRole("button", { name: "Save 1 line" })).toBeEnabled();
  // Nothing pushes the page wider than the screen (the table scrolls inside its box).
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test("a contract needs a rate and sane dates", async ({ page }) => {
  const c = page.getByTestId("contracts");
  await expect(c).toContainText("Day rate: $18,000");
  await c.getByRole("button", { name: "+ Add contract" }).click();
  const form = c.getByRole("region", { name: "New contract" });
  await form.getByLabel("Start date").fill("2026-12-10");
  await form.getByLabel("End date").fill("2026-12-01");
  await form.getByRole("button", { name: "+ Unit rate" }).click();
  await form.getByLabel("Unit rate name 1").fill("standby");
  await form.getByLabel("Unit rate 1").fill("10");
  await form.getByRole("button", { name: "Save contract" }).click();
  const alert = form.getByRole("alert");
  await expect(alert).toContainText("The end date is before the start date.");
  await expect(alert).toContainText('Call the "standby" unit rate something else');
});
