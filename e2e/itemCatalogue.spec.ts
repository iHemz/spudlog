import { expect, test } from "@playwright/test";

test("the pipe catalogue names items one way, warns on doubtful values and blocks duplicates", async ({ page }) => {
  await page.goto("/dev/tubulars");
  const form = page.getByRole("region", { name: "Add an item" });
  const add = form.getByRole("button", { name: "Add item" });

  await form.getByLabel("Size (OD, in)").fill("13 3/8");
  await form.getByLabel("Weight (lb/ft)").fill("72");
  await form.getByLabel("Grade").fill("l-80");
  await form.getByLabel("Connection").fill("btc");
  await form.getByLabel("Range").selectOption("R3");
  await expect(form).toContainText('Saved as 13-3/8" 72 lb/ft L80 BTC casing, R3');
  await expect(add).toBeEnabled();

  // A typing slip: 13.38 in the weight column. Saved with a warning, not blocked.
  await form.getByLabel("Weight (lb/ft)").fill("13.38");
  await expect(form).toContainText('would have a 0.09" wall, too thin for pipe');
  await expect(form).toContainText("You can save it; it will be listed for cleanup.");
  await expect(add).toBeEnabled();

  // The same as an item already in the catalogue, typed differently: blocked.
  await form.getByLabel("Size (OD, in)").fill("9.625");
  await form.getByLabel("Weight (lb/ft)").fill("47");
  await expect(form).toContainText('9-5/8" 47 lb/ft L80 BTC casing, R3 is already in the catalogue.');
  await expect(add).toBeDisabled();

  await form.getByLabel("Size (OD, in)").fill("nine");
  await expect(form).toContainText("Enter the size like 9-5/8, 9 5/8 or 9.625.");
  await expect(add).toBeDisabled();
});

test("the cleanup list shows what needs fixing, and Fix loads it into the form", async ({ page }) => {
  await page.goto("/dev/tubulars");
  const cleanup = page.getByRole("region", { name: "Cleanup" });
  await expect(cleanup).toContainText("Cleanup: 2 items to check");
  await expect(cleanup).toContainText('would have a 0.13" wall, too thin for pipe');
  await expect(cleanup).toContainText("Free text: add the size, weight, grade and connection");

  await cleanup.getByRole("button", { name: /^Fix 9-5\/8" 13\.38/ }).click();
  const form = page.getByRole("region", { name: "Edit item" });
  await expect(form.getByLabel("Weight (lb/ft)")).toHaveValue("13.38");
  await form.getByLabel("Weight (lb/ft)").fill("53.5");
  await expect(form).not.toContainText("too thin");
  await expect(form.getByRole("button", { name: "Save item" })).toBeEnabled();

  const catalogue = page.getByRole("region", { name: "Catalogue" });
  await catalogue.getByLabel("Search").fill("9-5/8 float");
  await expect(catalogue).toContainText("2 of 11 items");
  await catalogue.getByLabel("Search").fill("");
  await catalogue.getByLabel("Type").selectOption("tubing");
  await expect(catalogue).toContainText('3-1/2" 9.2 lb/ft L80 EUE tubing, R2');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});
