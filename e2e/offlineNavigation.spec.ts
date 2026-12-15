import { expect, test } from "@playwright/test";

// The real service worker, unlike the other specs.
test.use({ serviceWorkers: "allow" });

async function controlled(page: import("@playwright/test").Page) {
  await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, { timeout: 15_000 });
}

test("with no signal, an in-app link opens the page saved on the phone", async ({ page, context }) => {
  // Visit both pages once with signal, so the service worker keeps them.
  await page.goto("/demo");
  await controlled(page);
  await page.goto("/demo/reports/2026-12-14");
  await expect(page.getByText("38.9 ft/h")).toBeVisible();
  await page.goto("/demo");
  await controlled(page);

  await context.setOffline(true);
  await page.getByRole("link", { name: /14 Dec/ }).first().click();
  await expect(page).toHaveURL(/\/demo\/reports\/2026-12-14$/);
  await expect(page.getByText("38.9 ft/h")).toBeVisible();
  await expect(page.getByText("This page couldn’t load")).toHaveCount(0);
});

test("with no signal, a page never visited shows the offline page, not a crash", async ({ page, context }) => {
  await page.goto("/demo");
  await controlled(page);
  await context.setOffline(true);
  await page.getByRole("link", { name: /13 Dec/ }).first().click();
  await expect(page.getByRole("heading", { name: "No connection" })).toBeVisible();
});

// Signed-in pages are dynamic, so Next can't prefetch them: the link needs
// the network, and offline it must fall back to the copy the phone saved.
test("with no signal, a link to a dynamic page opens its saved copy", async ({ page, context }) => {
  await page.goto("/dev/links");
  await controlled(page);
  await page.goto("/dev/report-form");
  await expect(page.getByLabel("Depth at 06:00 (ft)")).toBeVisible();
  await page.goto("/dev/links");
  await controlled(page);

  await context.setOffline(true);
  await page.getByRole("link", { name: "Report form" }).click();
  await expect(page.getByLabel("Depth at 06:00 (ft)")).toBeVisible();
  await expect(page.getByText("This page couldn’t load")).toHaveCount(0);
});

test("with a signal that drops mid-click, the app still opens the saved copy", async ({ page, context }) => {
  await page.goto("/dev/links");
  await controlled(page);
  await page.goto("/dev/report-form");
  await page.goto("/dev/links");
  await controlled(page);

  // navigator.onLine stays true, but every request fails (weak signal).
  await context.route("**/*", (route) => route.abort("internetdisconnected"));
  await page.getByRole("link", { name: "Report form" }).click();
  await expect(page.getByLabel("Depth at 06:00 (ft)")).toBeVisible({ timeout: 10_000 });
});

// The wells list saves each well's pages in advance (WarmPages). The engineer
// may never have opened them with signal, so their code must be saved too.
test("a page saved in advance, never opened, works offline", async ({ page, context }) => {
  await page.goto("/dev/links");
  await controlled(page);
  await page.evaluate(() => navigator.serviceWorker.controller!.postMessage({ type: "warm", urls: ["/dev/report-form"] }));
  // Saved, and so is every script and style its HTML names.
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const saved = await caches.match("/dev/report-form", { ignoreVary: true });
          if (!saved) return "page not saved";
          const assets = [...new Set((await saved.text()).match(/\/_next\/static\/[^"'\s\\)<>]+/g) ?? [])];
          const missing = (await Promise.all(assets.map(async (u) => ((await caches.match(u)) ? null : u)))).filter(Boolean);
          return missing.length ? `${missing.length} files not saved` : "ready";
        }),
      { timeout: 20_000, intervals: [250] },
    )
    .toBe("ready");

  await context.setOffline(true);
  await page.getByRole("link", { name: "Report form" }).click();
  const depth = page.getByLabel("Depth at 06:00 (ft)");
  await expect(depth).toBeVisible();
  // Interactive, not just HTML: the footage updates as the depth is typed.
  // Typing before the page has started up is lost, so retry until it reacts.
  await expect(async () => {
    await depth.fill("");
    await depth.fill("6700");
    await expect(page.locator("p", { hasText: "from 6,100 ft" })).toContainText(/^600 ft/, { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
});

// iPhone Safari shows an error, instead of a full page load, when a link's
// background fetch fails. So offline, links never make that fetch.
test("offline, a link loads the page in full and fetches nothing in the background", async ({ page, context }) => {
  await page.goto("/dev/links");
  await controlled(page);
  await page.goto("/dev/report-form");
  await page.goto("/dev/links");
  await controlled(page);

  const background: string[] = [];
  page.on("request", (r) => {
    const h = r.headers();
    // Prefetches of links on screen are fine (they just fail offline); the
    // click itself must not fetch the page in the background.
    if (h["next-router-prefetch"] || h["purpose"] === "prefetch") return;
    if (new URL(r.url()).searchParams.has("_rsc") || h["rsc"]) background.push(r.url());
  });
  await context.setOffline(true);
  await page.getByRole("link", { name: "Report form" }).click();
  await expect(page.getByLabel("Depth at 06:00 (ft)")).toBeVisible();
  expect(background).toEqual([]);
});

test("after a lost connection, the crash screen reloads the page once by itself", async ({ page, context }) => {
  await page.goto("/dev/crash");
  await controlled(page);
  await page.reload(); // now saved by the service worker
  await context.setOffline(true);

  let loads = 0;
  page.on("load", () => loads++);
  await page.getByRole("button", { name: "Lose the connection" }).click();
  // The saved copy is back with no tap on "Try again".
  await expect(page.getByRole("button", { name: "Lose the connection" })).toBeVisible();
  expect(loads).toBe(1);

  // A second crash right away stays on the screen: no reload loop.
  await page.getByRole("button", { name: "Lose the connection" }).click();
  await expect(page.getByRole("heading", { name: "No connection" })).toBeVisible();
  await page.waitForTimeout(1500);
  expect(loads).toBe(1);
});

test("the wells list says when this browser is ready to work offline", async ({ page }) => {
  await page.goto("/dev/links");
  await controlled(page);
  await page.reload(); // the helper now runs this page and saves the form
  await expect(page.getByText("Ready offline: 1 page saved on this device.")).toBeVisible({ timeout: 20_000 });
  await page.getByText("Ready offline").click();
  await expect(page.getByText("Running on this page")).toBeVisible();
});
