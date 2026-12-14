import { defineConfig, devices } from "@playwright/test";

const PORT = 3111;

/**
 * End-to-end tests against a production build (run `pnpm build` first).
 * The report form and CSV import are tested on /dev playground pages, which
 * render the real components over the demo well with no login or database;
 * the sync endpoint is stubbed per test with page.route.
 */
export default defineConfig({
  testDir: "e2e",
  outputDir: "e2e/.output",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    // The service worker would cache pages between tests; the outbox is what's under test.
    serviceWorkers: "block",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `pnpm start -p ${PORT}`,
    url: `http://localhost:${PORT}/demo`,
    reuseExistingServer: !process.env.CI,
    env: { SPUDLOG_PLAYGROUND: "1" },
    timeout: 120_000,
  },
});
