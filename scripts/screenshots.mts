/**
 * Regenerates the README screenshots (1440x900) from the public demo:
 *   BASE_URL=https://spudlog.williamsab.dev npx tsx scripts/screenshots.mts
 * or from a local production build (pnpm start -p 3111).
 *
 * PHONE=1 also shoots the phone images. The report form one needs the /dev
 * playground, so run that against a local build with SPUDLOG_PLAYGROUND=1.
 */
import { chromium, devices } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3111";
const OUT = "docs/screenshots";

const browser = await chromium.launch();
const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const phone = await browser.newContext({ ...devices["Pixel 7"] });

async function shot(ctx: typeof desktop, path: string, file: string, prepare?: (page: Awaited<ReturnType<typeof desktop.newPage>>) => Promise<void>) {
  const page = await ctx.newPage();
  await page.goto(BASE + path);
  await page.waitForLoadState("networkidle");
  await prepare?.(page);
  await page.screenshot({ path: `${OUT}/${file}`, fullPage: false });
  await page.close();
  console.log("saved", file);
}

await shot(desktop, "/demo", "dashboard.png");
await shot(desktop, "/demo/reports/2026-12-14", "daily-report.png", async (page) => {
  await page.emulateMedia({ media: "print" });
});
await shot(desktop, "/demo/costs", "costs.png");
await shot(desktop, "/demo/tubulars", "tubulars.png", async (page) => {
  await page.getByRole("heading", { name: "Running tally", exact: true }).evaluate((el) => el.scrollIntoView({ block: "start" }));
});

if (process.env.PHONE) {
await shot(phone, "/dev/report-form", "report-form-phone.png", async (page) => {
  await page.getByText("Test playground").evaluate((el) => el.remove());
  await page.getByLabel("Depth at 06:00 (ft)").fill("6700");
  await page.getByLabel("To", { exact: true }).nth(0).fill("00:00");
  await page.getByRole("button", { name: "+ Add line" }).click();
  await page.getByLabel("To", { exact: true }).nth(1).fill("02:30");
  await page.getByRole("combobox", { name: /^Code/ }).nth(1).selectOption("npt");
  await page.getByRole("combobox", { name: /^NPT cause/ }).selectOption("equipment");
  await page.getByLabel("Vendor (if any)").fill("Atlas Rig Services");
  await page.getByLabel("Description").nth(1).fill("Top drive repair");
  await page.locator("li").nth(1).scrollIntoViewIfNeeded();
});
await shot(phone, "/demo", "dashboard-phone.png");
}

await browser.close();
