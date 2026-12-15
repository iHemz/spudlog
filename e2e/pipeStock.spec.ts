import { expect, test } from "@playwright/test";

test("the stock view sums movements by location and flags low and below-zero stock", async ({ page }) => {
  await page.goto("/dev/tubulars/stock");
  const stock = page.getByTestId("stock");
  await expect(stock.getByRole("region", { name: "Stock flags" })).toContainText("1 item below zero");
  await expect(stock.getByRole("region", { name: "Stock flags" })).toContainText("3 items low: fewer than 10 joints in the yards.");

  const intermediate = stock.getByRole("listitem").filter({ hasText: /^9-5\/8" 47 lb\/ft L80 BTC casing, R3/ });
  await expect(intermediate).toContainText("160 joints");
  await expect(intermediate).toContainText("Yard: Onne yard · 8 jts");
  await expect(intermediate).toContainText("Well: Demo-7 · 149 jts");
  await expect(intermediate).toContainText("Vendor: Coastal Pipe Inspection · 3 jts");
  await expect(stock.getByRole("listitem").filter({ hasText: /^3-1\/2" 9\.2 lb\/ft/ })).toContainText("Below zero at a location");

  await stock.getByLabel("Low below (joints in yards)").fill("5");
  await expect(stock.getByRole("region", { name: "Stock flags" })).toContainText("1 item low: fewer than 5 joints");
  await stock.getByLabel("Location").selectOption({ label: "Coastal Pipe Inspection" });
  await expect(stock.getByRole("region", { name: "Stock", exact: true })).toContainText("1 of 8 items in stock");
});

test("a movement is checked as it's typed: wrong ends block, doubtful counts warn", async ({ page }) => {
  await page.goto("/dev/tubulars/stock");
  const form = page.getByTestId("movements").getByRole("region", { name: "Record a movement" });
  const record = form.getByRole("button", { name: /^Record/ });

  await form.getByLabel("Kind").selectOption("transfer");
  await form.getByLabel("Item").selectOption({ label: '9-5/8" 47 lb/ft L80 BTC casing, R3' });
  await form.getByLabel("From", { exact: true }).selectOption({ label: "Onne yard" });
  await form.getByLabel("Joints").fill("12");
  await expect(form).toContainText("Choose where the pipe goes.");
  await expect(record).toBeDisabled();

  // Demo-8 has no location yet: it's offered, and made on save.
  await form.getByLabel("To", { exact: true }).selectOption({ label: "Demo-8" });
  await expect(form).toContainText("Onne yard holds 8 joints of this item; taking 12 leaves -4.");
  await expect(record).toBeEnabled();
  await form.getByLabel("Length (ft, optional)").fill("150");
  await expect(form).toContainText("12.5 ft a joint is outside R3 casing (34 to 48 ft)");

  await form.getByLabel("Kind").selectOption("correction");
  await form.getByLabel("At", { exact: true }).selectOption({ label: "Onne yard" });
  await expect(form).toContainText("Say why the stock is corrected.");
  await form.getByLabel("Reason").fill("Recount after inspection");
  await expect(record).toBeEnabled();
});

test("the movement log filters by item, kind and location", async ({ page }) => {
  await page.goto("/dev/tubulars/stock");
  const log = page.getByTestId("movements").getByRole("region", { name: "Movement log" });
  await expect(log).toContainText("16 movements");
  await log.getByLabel("Kind").selectOption("reject");
  await expect(log).toContainText("1 of 16 movements");
  await expect(log).toContainText("Demo-7 → Coastal Pipe Inspection · Damaged pin threads");
  await log.getByLabel("Kind").selectOption("");
  await log.getByLabel("Item").fill("tubing");
  await expect(log).toContainText("2 of 16 movements");
});

test("a stock sheet is previewed row by row before anything is saved", async ({ page }) => {
  await page.goto("/dev/tubulars/stock");
  const imp = page.getByTestId("import");
  await imp.getByLabel("Pasted stock sheet").fill(
    [
      "item\tlocation\tjts\tlength",
      '9-5/8" 47# L-80 BTC R3\tOnne yard\t20\t826',
      "13-3/8 72# N80 BTC R3\tWarri yard\t14\t",
      "9 5/8 mixed weights, old yard\tDemo-8\t5\t",
      "\tOnne yard\tsix\t",
    ].join("\n"),
  );
  const preview = imp.getByRole("region", { name: "Import preview" });
  await expect(preview).toContainText("3 lines ready, 39 joints · 1 problem");
  await expect(preview).toContainText('New items: 13-3/8" 72 lb/ft N80 BTC casing, R3');
  await expect(preview).toContainText("New locations: Warri yard (yard); Demo-8 (well)");
  await expect(preview).toContainText("Row 5: no item.");
  await expect(preview).toContainText("Onne yard already holds 8 joints of this item; this adds 20.");
  await expect(preview.getByRole("button", { name: "Import 3 lines" })).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});
