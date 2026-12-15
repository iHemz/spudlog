import { expect, test, type Page, type Route } from "@playwright/test";

const SYNC = "**/api/v1/sync/reports";
type SyncBody = { reports: { wellId: string; report: { reportDate: string; depth0600Ft: number; lines: { code: string; nptCategory: string | null; vendor: string }[] } }[] };

/** Answers the sync endpoint as the server would for a good report. */
async function acceptAll(route: Route, seen: SyncBody[] = []) {
  const body = route.request().postDataJSON() as SyncBody;
  seen.push(body);
  await route.fulfill({ json: { results: body.reports.map((r) => ({ id: (r.report as unknown as { id: string }).id, status: "created" })) } });
}

/** Fills a complete day on the demo well: 18 h drilling, 2.5 h NPT, 3.5 h circulating. */
async function fillDay(page: Page, depth = "6700") {
  await page.getByLabel("Depth at 06:00 (ft)").fill(depth);
  await page.getByLabel("To", { exact: true }).nth(0).fill("00:00");
  await page.getByRole("button", { name: "+ Add line" }).click();
  await page.getByLabel("To", { exact: true }).nth(1).fill("02:30");
  await page.getByRole("combobox", { name: /^Code/ }).nth(1).selectOption("npt");
  await page.getByRole("combobox", { name: /^NPT cause/ }).selectOption("equipment");
  await page.getByLabel("Vendor (if any)").fill("Atlas Rig Services");
  await page.getByRole("button", { name: "+ Add line" }).click();
  await page.getByLabel("To", { exact: true }).nth(2).fill("06:00");
  await page.getByRole("combobox", { name: /^Code/ }).nth(2).selectOption("circulating");
}

test.beforeEach(async ({ page }) => {
  await page.goto("/dev/report-form");
  // Each test starts with an empty outbox.
  await page.evaluate(() => indexedDB.deleteDatabase("spudlog"));
  await page.reload();
});

test("prefills the next day and chains lines to 24 hours", async ({ page }) => {
  await expect(page.getByLabel("Report date (06:00)")).toHaveValue("2026-12-15");
  await expect(page.getByLabel("Bit / BHA")).not.toHaveValue("");
  await fillDay(page);
  await expect(page.getByLabel("From", { exact: true }).nth(1)).toHaveValue("00:00");
  await expect(page.getByLabel("From", { exact: true }).nth(2)).toHaveValue("02:30");
  await expect(page.getByRole("status").filter({ hasText: "of 24 h" })).toHaveText("24 of 24 h");
  // Footage: 6,700 ft today less 6,100 ft on the last report.
  await expect(page.locator("p", { hasText: "from 6,100 ft" })).toContainText(/^600 ft/);
});

test("catches mistakes on the device before sending anything", async ({ page }) => {
  let sent = 0;
  await page.route(SYNC, (route) => {
    sent++;
    return route.abort();
  });
  await fillDay(page, "5000");
  await page.getByLabel("To", { exact: true }).nth(2).fill("05:00");
  await page.getByRole("button", { name: "Save report" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "Please fix" });
  await expect(alert).toContainText("shallower than the previous report");
  await expect(alert).toContainText("1 h are missing to reach 24 h");
  expect(sent).toBe(0);
});

test("sends a complete report with its NPT", async ({ page }) => {
  const seen: SyncBody[] = [];
  await page.route(SYNC, (route) => acceptAll(route, seen));
  await fillDay(page);
  await page.getByRole("button", { name: "Save report" }).click();
  await expect.poll(() => seen.length).toBe(1);
  const [{ report }] = seen[0].reports;
  expect(report).toMatchObject({ reportDate: "2026-12-15", depth0600Ft: 6700 });
  expect(report.lines.map((l) => l.code)).toEqual(["drilling", "npt", "circulating"]);
  expect(report.lines[1]).toMatchObject({ nptCategory: "equipment", vendor: "Atlas Rig Services" });
});

test("keeps the report on the device offline and sends it when the connection returns", async ({ page }) => {
  await page.route(SYNC, (route) => route.abort("internetdisconnected"));
  await fillDay(page);
  await page.getByRole("button", { name: "Save report" }).click();
  await expect(page.getByText("Saved on this device")).toBeVisible();
  await expect(page.getByText("1 waiting to sync")).toBeVisible();

  // Closing the tab loses nothing.
  await page.reload();
  await expect(page.getByText("1 waiting to sync")).toBeVisible();
  await expect(page.getByText("unsent version of this report")).toBeVisible();

  const seen: SyncBody[] = [];
  await page.unroute(SYNC);
  await page.route(SYNC, (route) => acceptAll(route, seen));
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  // While sending, the badge reads "Syncing…": wait for the request itself.
  await expect.poll(() => seen.length).toBe(1);
  await expect(page.getByText("1 waiting to sync")).toBeHidden();
});
