import { expect, test, type Route } from "@playwright/test";

const SYNC = "**/api/v1/sync/tallies";
const DEMO = "/dev/tubulars/tally?id=00000000-0000-4000-c000-000000000001";
type SyncBody = {
  tallies: {
    wellId: string;
    tally: { id: string; lines: { lengthFt: number }[] };
  }[];
};

async function acceptAll(route: Route, seen: SyncBody[] = []) {
  const body = route.request().postDataJSON() as SyncBody;
  seen.push(body);
  await route.fulfill({
    json: {
      results: body.tallies.map((t) => ({ id: t.tally.id, status: "created" })),
    },
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto(DEMO);
  // Each test starts with an empty outbox.
  await page.evaluate(() => indexedDB.deleteDatabase("spudlog"));
  await page.reload();
});

test("the demo tally stacks depths up from the shoe and flags a short joint", async ({
  page,
}) => {
  const summary = page.getByRole("region", { name: "Tally summary" });
  await expect(summary).toContainText("4,981.02 ft");
  await expect(summary).toContainText("121 joints");
  await expect(summary).toContainText("Float collar at4,914.83 ft");
  await expect(summary).toContainText("Left to run18.98 ft");
  await expect(
    page.getByRole("listitem", { name: "Line 1", exact: true }),
  ).toContainText("4,998.35 ft to 5,000.00 ft");

  const checks = page.getByRole("region", { name: "Tally checks" });
  await expect(checks).toContainText(
    "Check the length of joint 57 (4.15 ft, R3 is 34 to 48).",
  );
  await expect(checks).toContainText("Choose the item for joint 88");

  // Joint 57 sits at position 59 (shoe, two shoe-track joints, collar first).
  await page.getByLabel("Length, line 59").fill("41.55");
  await expect(checks).not.toContainText("joint 57");
  await expect(summary).toContainText("Too long by18.42 ft");
  await expect(checks).toContainText(
    "The string is 18.42 ft too long for the hanger depth",
  );
});

test("a new tally is built line by line, checked and reordered", async ({
  page,
}) => {
  await page.goto("/dev/tubulars/tally");
  await expect(page).toHaveURL(/\?id=[0-9a-f-]{36}$/);
  const add = page.getByRole("form", { name: "Add a line" });
  const length = add.getByLabel("Length (ft)");

  await expect(add.getByLabel("Next")).toHaveValue("shoe");
  await expect(add.getByLabel("Item")).toHaveValue(/.+/);
  await length.fill("1.6");
  await length.press("Enter");
  await expect(add.getByLabel("Joint no.")).toHaveValue("1");
  await add
    .getByLabel("Item")
    .selectOption({ label: '9-5/8" 47 lb/ft L80 BTC casing, R3' });
  await length.fill("41.2");
  await length.press("Enter");
  await add.getByLabel("Next").selectOption("collar");
  await length.fill("1.4");
  await length.press("Enter");
  await expect(add.getByLabel("Next")).toHaveValue("joint");
  await expect(add.getByLabel("Joint no.")).toHaveValue("2");
  await length.fill("40.9");
  await length.press("Enter");

  await page
    .getByRole("textbox", { name: "String" })
    .fill('9-5/8" intermediate casing');
  await page.getByLabel("Shoe depth (ft)").fill("1000");
  const summary = page.getByRole("region", { name: "Tally summary" });
  await expect(summary).toContainText("85.10 ft");
  await expect(summary).toContainText("2 joints");
  await expect(
    page.getByRole("listitem", { name: "Line 4", exact: true }),
  ).toContainText("914.90 ft to 955.80 ft");
  await expect(page.getByRole("region", { name: "Tally checks" })).toHaveCount(
    0,
  );
  await expect(summary).toContainText(/Kept on this device at \d\d:\d\d/);

  await page.getByRole("button", { name: "Move line 1 down" }).click();
  await expect(
    page.getByRole("region", { name: "Tally checks" }),
  ).toContainText("The float shoe should be the first line");
  await page.getByRole("button", { name: "Move line 2 up" }).click();
  await expect(page.getByRole("region", { name: "Tally checks" })).toHaveCount(
    0,
  );

  await page.getByRole("button", { name: "Remove line 4" }).click();
  await expect(summary).toContainText("1 joint");
  await expect(summary).toContainText("44.20 ft");
});

test("keeps the tally on the device offline and sends it when the connection returns", async ({
  page,
}) => {
  await page.route(SYNC, (route) => route.abort("internetdisconnected"));
  await page.getByLabel("Length, line 59").fill("41.55");
  await page.getByRole("button", { name: "Save tally" }).click();
  await expect(page.getByText("Saved on this device")).toBeVisible();
  await expect(page.getByText("1 waiting to sync")).toBeVisible();

  // Closing the tab loses nothing: the device copy wins over the page's.
  await page.reload();
  await expect(
    page.getByText("Showing the edits saved on this device"),
  ).toBeVisible();
  await expect(page.getByLabel("Length, line 59")).toHaveValue("41.55");

  const seen: SyncBody[] = [];
  await page.unroute(SYNC);
  await page.route(SYNC, (route) => acceptAll(route, seen));
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => seen.length).toBe(1);
  await expect(page.getByText("1 waiting to sync")).toBeHidden();
  expect(seen[0].tallies[0].tally.lines).toHaveLength(123);
  expect(seen[0].tallies[0].tally.lines[58].lengthFt).toBe(41.55);
});

test("spaces out the demo string with the well's 10 ft pup and an 8 ft one to order", async ({ page }) => {
  const panel = page.getByRole("region", { name: "Space-out" });
  await expect(panel).toContainText("The string is 18.98 ft short of the hanger.");
  const best = panel.getByRole("listitem", { name: "Space-out option 1" });
  await expect(best).toContainText("From Demo-7: 10 ft pup");
  await expect(best).toContainText("To order (not in the catalogue): 8 ft pup");
  await expect(panel.getByRole("listitem", { name: "Space-out option 2" })).toContainText("To order (not in the catalogue): 12 ft and 6 ft pups");
  await expect(best).toContainText("Shoe at 4,999.02 ft, 0.98 ft above target.");

  await best.getByRole("button", { name: "Apply" }).click();
  await expect(panel).toContainText("Spaced out: the shoe lands 0.98 ft above its target, at 4,999.02 ft.");
  await expect(page.getByRole("region", { name: "Tally summary" })).toContainText("2 pups");
  // The pups go just below the top joint.
  await expect(page.getByLabel("Kind, line 123")).toHaveValue("pup");
  await expect(page.getByLabel("Length, line 124")).toHaveValue("8");
  await expect(page.getByLabel("Kind, line 125")).toHaveValue("joint");

  // Measured, the 8 ft pup is 8.3 ft: still within tolerance.
  await page.getByLabel("Length, line 124").fill("8.3");
  await expect(panel).toContainText("the shoe lands 0.68 ft above its target");
});

test("leaves a joint on the rack when the string is too long", async ({ page }) => {
  await page.getByLabel("Length, line 59").fill("41.55");
  const panel = page.getByRole("region", { name: "Space-out" });
  await expect(panel).toContainText("The string is 18.42 ft too long for the hanger.");
  const best = panel.getByRole("listitem", { name: "Space-out option 1" });
  await expect(best).toContainText(/Leave out joint \d+/);
  await best.getByRole("button", { name: "Apply" }).click();
  await expect(panel).toContainText("Spaced out");
  await expect(page.getByRole("region", { name: "Tally checks" })).not.toContainText("too long");

  await panel.getByLabel("Space-out tolerance (ft)").fill("0");
  await expect(panel).not.toContainText("Spaced out");
});

test("a refusal from the server is shown and flagged, and the badge links back to the tally", async ({
  page,
}) => {
  await page.route(SYNC, async (route) => {
    const body = route.request().postDataJSON() as SyncBody;
    await route.fulfill({
      json: {
        results: body.tallies.map((t) => ({
          id: t.tally.id,
          status: "rejected",
          errors: ["This tally has been run: reopen it to change it."],
        })),
      },
    });
  });
  await page.getByRole("button", { name: "Save tally" }).click();
  await expect(
    page.getByRole("region", { name: "Tally checks" }),
  ).toContainText("This tally has been run: reopen it to change it.");
  const badge = page.getByRole("button", { name: "1 needs attention" });
  await expect(badge).toBeVisible();
  await badge.click();
  const link = page.getByRole("link", {
    name: 'Demo-7 · Tally: 9-5/8" intermediate casing',
  });
  await expect(link).toHaveAttribute(
    "href",
    /\/wells\/[0-9a-f-]{36}\/tally\?id=00000000-0000-4000-c000-000000000001$/,
  );
  await expect(page.getByText("Refused by the server")).toBeVisible();
});

test("a newer edit from someone else wins, and says so", async ({ page }) => {
  await page.route(SYNC, async (route) => {
    const body = route.request().postDataJSON() as SyncBody;
    await route.fulfill({
      json: {
        results: body.tallies.map((t) => ({
          id: t.tally.id,
          status: "conflict",
        })),
      },
    });
  });
  await page.getByRole("button", { name: "Save tally" }).click();
  await expect(
    page.getByRole("region", { name: "Tally checks" }),
  ).toContainText("Someone saved a newer version of this tally");
});

test("errors block saving and keeping the tally; warnings don't", async ({
  page,
}) => {
  await page.getByLabel("Hanger depth (ft)").fill("6000");
  await expect(
    page.getByRole("region", { name: "Tally checks" }),
  ).toContainText("The hanger must be shallower than the shoe.");
  await expect(page.getByRole("button", { name: "Save tally" })).toBeDisabled();
  await expect(
    page.getByRole("region", { name: "Tally summary" }),
  ).toContainText("Not kept on the device until the errors below are fixed.");
  await page.getByLabel("Hanger depth (ft)").fill("0");
  // Only warnings left (joint 57, joint 88): it can be saved.
  await expect(page.getByRole("button", { name: "Save tally" })).toBeEnabled();
});

test("marking as run waits for every joint's item", async ({ page }) => {
  const run = page.getByRole("region", { name: "Save and run" });
  await expect(run).toContainText(
    "Before marking it as run: Choose the item for joint 88 first.",
  );
  await expect(run.getByRole("button", { name: "Mark as run" })).toBeDisabled();
  // Joint 88 is line 90.
  await page
    .getByLabel("Item, line 90")
    .selectOption({ label: '9-5/8" 47 lb/ft L80 BTC casing, R3' });
  await expect(run).not.toContainText("Before marking it as run");
  await expect(run.getByRole("button", { name: "Mark as run" })).toBeEnabled();
  await expect(run).toContainText(
    'takes 1 × 9-5/8" BTC float shoe, 121 × 9-5/8" 47 lb/ft L80 BTC casing, R3, 1 × 9-5/8" BTC float collar',
  );
});

test("a tally that isn't on this device or the server says so", async ({
  page,
}) => {
  await page.goto(
    "/dev/tubulars/tally?id=00000000-0000-4000-c000-0000000000ff",
  );
  await expect(
    page.getByText("This tally isn't saved on this device"),
  ).toBeVisible();
});

test("on a phone, tapping an input doesn't zoom and the line buttons are big enough for gloves", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "phone only");
  // iOS zooms the page into any input with text under 16 px.
  const small = await page.evaluate(
    () =>
      [
        ...document.querySelectorAll(
          "input:not([type=checkbox]):not([type=file]), select, textarea",
        ),
      ].filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16).length,
  );
  expect(small).toBe(0);
  for (const name of ["Move line 2 up", "Move line 2 down", "Remove line 2"]) {
    const box = (await page
      .getByRole("button", { name, exact: true })
      .boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(40);
  }
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width);
});
