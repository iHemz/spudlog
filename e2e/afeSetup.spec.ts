import { expect, test } from "@playwright/test";

test("an AFE pasted from Excel becomes budget lines with a naira total", async ({ page }) => {
  await page.goto("/dev/afe");
  await page.getByLabel("Pasted AFE").fill("Rig\t\t$450,000\nMud\t12-1/4\t85,000,000\nCatering\t\t10\nContingency\t\t40000000");
  await page.getByRole("button", { name: "Read pasted lines" }).click();

  // The bad row is named; the good ones replace the starting line.
  await expect(page.getByRole("alert").filter({ hasText: "Catering" })).toContainText('Row 3: "Catering" isn\'t a cost bucket');
  await expect(page.getByLabel("Bucket, line 1")).toHaveValue("rig");
  await expect(page.getByLabel("Currency, line 1")).toHaveValue("USD");
  await expect(page.getByLabel("Section, line 2")).toHaveText(/12-1\/4" section/);
  await expect(page.getByLabel("Bucket, line 4")).toHaveCount(0);

  // USD needs a rate before it counts towards the total.
  const total = page.getByRole("region", { name: "AFE total" });
  await expect(total).toContainText("Enter the exchange rate");
  await page.getByLabel("Exchange rate (₦ per $1)").fill("1500");
  await expect(total).toContainText("₦800,000,000"); // 675m + 85m + 40m
});

test("the AFE form catches mistakes before saving", async ({ page }) => {
  await page.goto("/dev/afe");
  await page.getByLabel("Currency, line 1").selectOption("USD");
  await page.getByLabel("Amount, line 1").fill("1000");
  await page.getByRole("button", { name: "+ Add line" }).click();
  await page.getByLabel("Bucket, line 2").selectOption("rig");
  await page.getByLabel("Currency, line 2").selectOption("USD");
  await page.getByLabel("Amount, line 2").fill("500");
  await page.getByRole("button", { name: "Save AFE" }).click();

  const alert = page.getByRole("alert").filter({ hasText: "twice" });
  await expect(alert).toContainText("Rig in USD appears twice; combine them.");
  await expect(alert).toContainText("Some lines are in USD: enter the exchange rate");
});
