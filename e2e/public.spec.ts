import { expect, test } from "@playwright/test";

test("the demo dashboard opens a printable daily report", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByRole("heading", { name: "Demo-7" })).toBeVisible();
  await page.getByRole("link", { name: "14 Dec 2026" }).click();
  await expect(page).toHaveURL(/\/demo\/reports\/2026-12-14$/);
  await expect(page.getByText("Daily drilling report · Demo Drilling Co.")).toBeVisible();
  await expect(page.getByText("38.9 ft/h")).toBeVisible();
});

test("signed-in pages send visitors to sign in", async ({ page }) => {
  await page.goto("/wells");
  await expect(page).toHaveURL(/\/login/);
});

for (const path of ["/", "/demo", "/demo/reports/2026-12-14", "/dev/report-form", "/login"]) {
  test(`${path} fits the screen without sideways scrolling`, async ({ page }) => {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

// Runs without a database (as in CI): a malformed token is refused before any lookup.
test("a malformed invitation link explains itself", async ({ page }) => {
  await page.goto("/join/not-a-token");
  await expect(page.getByRole("heading", { name: "This link has expired" })).toBeVisible();
});

test("the team page needs a signed-in member", async ({ page }) => {
  await page.goto("/team");
  await expect(page).toHaveURL(/\/login/);
});

// Without a database (as here) the proxy sends app pages to /login, which explains.
test("the pipe pages need a signed-in member", async ({ page }) => {
  await page.goto("/tubulars/needs");
  await expect(page).toHaveURL(/\/login/);
});

// Service workers are blocked in this spec, as in a private tab or with website data blocked.
test("the offline check says so when the offline helper can't run", async ({ page }) => {
  await page.goto("/dev/links");
  await expect(page.getByText(/^! /)).toBeVisible();
  await expect(page.getByText(/can't keep Spudlog for offline use|isn't running on this page/)).toBeVisible();
});
