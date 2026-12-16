import { expect, test } from "@playwright/test";

test("loading skeletons tell screen readers what is loading", async ({ page }) => {
  await page.goto("/dev/skeletons");
  for (const label of ["Loading well…", "Loading wells…", "Loading costs…", "Loading the report form…"]) {
    await expect(page.getByRole("status").filter({ hasText: label })).toHaveAttribute("aria-busy", "true");
  }
});

test("with reduced motion, the skeletons hold still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/dev/skeletons");
  const block = page.getByRole("status").first().locator("span[aria-hidden]").first();
  await expect(block).toHaveCSS("animation-name", "none");
});
