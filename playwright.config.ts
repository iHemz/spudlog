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
  // One `next start` serves every worker, and the offline specs run a real
  // service worker that downloads each page's files. Past three browsers at
  // once the server falls behind and page loads time out, which reads as a
  // failure in tests that are fine. With three, a full run takes about 5 minutes.
  workers: process.env.CI ? 2 : 3,
  // Room for a slow page under load; a real hang still fails.
  timeout: 45_000,
  expect: { timeout: 10_000 },
  // A test that passes on its retry is reported as flaky, not hidden.
  retries: 1,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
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
