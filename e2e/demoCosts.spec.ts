import { expect, test } from "@playwright/test";
import * as XLSX from "xlsx";

test("the public demo shows the well's costs, cash plan and ticket check", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("link", { name: "Its costs" }).click();
  await expect(page.getByRole("heading", { name: "Demo-7 costs" })).toBeVisible();

  const summary = page.getByRole("region", { name: "Cost summary" });
  await expect(summary).toContainText("₦2,755,000,000");
  await expect(summary).toContainText("66.6% of the AFE");
  const flags = page.getByRole("region", { name: "Flags" });
  await expect(flags).toContainText("Logistics: ₦4,400,000 over budget");
  await expect(flags).toContainText("Cement: 93.1% of budget spent");

  const finalCost = page.getByRole("region", { name: "Final cost" });
  await expect(finalCost).toContainText("₦2,411,859,375");
  await expect(finalCost).toContainText("₦343,140,625 under");
  await expect(finalCost).toContainText("14 days to 28 Dec 2026");

  await expect(page.getByRole("listitem").filter({ hasText: "Not supported by the DDR" })).toContainText("4 h was NPT caused by Atlas Rig Services");
  // Read-only: no fix buttons on the demo.
  await expect(page.getByRole("button", { name: "Remove the filled lines" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("the demo cost report prints the same numbers", async ({ page }) => {
  await page.goto("/demo/costs/report");
  await expect(page.getByRole("heading", { name: "Demo-7" })).toBeVisible();
  await expect(page.getByText("To 14 Dec 2026")).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: /^Logistics/ })).toContainText("Over budget");
  await expect(page.getByRole("region", { name: "Summary" })).toContainText("₦2,411,859,375");
  await expect(page.getByRole("button", { name: "Print / save as PDF" })).toBeVisible();
});

test("the demo cost workbook downloads", async ({ request }) => {
  const res = await request.get("/api/v1/demo/costs/export");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-disposition"]).toContain("Demo-7 costs 2026-12-14.xlsx");
  const wb = XLSX.read(await res.body());
  expect(wb.SheetNames).toContain("Cash plan");
});

test("the cost export needs a signed-in member", async ({ request }) => {
  const res = await request.get("/api/v1/wells/00000000-0000-4000-8000-000000000001/costs/export");
  expect(res.status()).toBe(401);
});
