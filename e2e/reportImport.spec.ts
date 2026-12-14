import { expect, test } from "@playwright/test";

test("previews a CSV, skips days already reported, and imports the rest", async ({ page }) => {
  await page.goto("/dev/report-import");
  await page.evaluate(() => indexedDB.deleteDatabase("spudlog"));
  const seen: number[] = [];
  await page.route("**/api/v1/sync/reports", async (route) => {
    const body = route.request().postDataJSON() as { reports: { report: { id: string } }[] };
    seen.push(body.reports.length);
    await route.fulfill({ json: { results: body.reports.map((r) => ({ id: r.report.id, status: "created" })) } });
  });

  await page.getByLabel("CSV rows").fill(
    [
      "date,depth_ft,from,to,code,description,npt_cause,vendor",
      "2026-12-14,6100,06:00,06:00,drilling,already reported,,",
      "2026-12-15,6600,06:00,02:00,drilling,Drill ahead,,",
      "2026-12-15,,02:00,06:00,npt,Wait on weather,weather,",
      "16/12/2026,7100,06:00,06:00,drilling,Drill ahead,,",
      "2026-12-17,7000,06:00,06:00,drilling,Shallower: refused,,",
    ].join("\n"),
  );

  const rows = page.locator("tbody tr");
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText("Already reported");
  await expect(rows.nth(1)).toContainText("Ready");
  await expect(rows.nth(2)).toContainText("Ready");
  await expect(rows.nth(3)).toContainText("shallower than the previous report");

  await page.getByRole("button", { name: "Import 2 reports" }).click();
  await expect(page.getByText("2 reports saved")).toBeVisible();
  expect(seen).toEqual([2]);
});
