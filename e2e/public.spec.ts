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

test("an unknown or malformed invitation link explains itself", async ({ page }) => {
  for (const token of ["not-a-token", "8b0e7c2a-1f3d-4c5e-9a7b-6d2e1f0a9b8c"]) {
    await page.goto(`/join/${token}`);
    await expect(page.getByRole("heading", { name: "This link has expired" })).toBeVisible();
  }
});

test("the team page needs a signed-in member", async ({ page }) => {
  await page.goto("/team");
  await expect(page).toHaveURL(/\/login\?next=%2Fteam/);
});
