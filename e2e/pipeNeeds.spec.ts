import { expect, test } from "@playwright/test";

test("needs are set against stock: shortages to order, and a suggestion from the section depth", async ({
  page,
}) => {
  await page.goto("/dev/tubulars/needs");
  const short = page.getByRole("region", { name: "Shortages" });
  await expect(short.getByRole("listitem").nth(0)).toContainText(
    'Order 33 joints of 3-1/2" 9.2 lb/ft L80 EUE tubing, R2',
  );
  await expect(short.getByRole("listitem").nth(0)).toContainText(
    "Wells need 33 (Demo-7 33); the yards hold 0.",
  );
  await expect(short.getByRole("listitem").nth(1)).toContainText(
    'Order 8 joints of 7" 29 lb/ft L80 LTC casing, R3',
  );

  const table = page.getByRole("region", { name: "Needs by well" });
  const intermediate = table
    .getByRole("row")
    .filter({ hasText: '9-5/8" 47 lb/ft L80 BTC casing, R3' });
  await expect(intermediate.getByRole("cell")).toHaveText([
    /Demo-7/,
    "129",
    "149",
    "0",
    "✓",
  ]);

  const form = page.getByRole("region", { name: "Add a need" });
  await form
    .getByLabel("Section")
    .selectOption({ label: '17-1/2" hole, 13-3/8" casing (to 1,200 ft)' });
  await form
    .getByLabel("Item")
    .selectOption({ label: '13-3/8" 68 lb/ft N80 BTC casing, R3' });
  await form.getByRole("button", { name: "Suggest 31" }).click();
  await expect(form.getByLabel("Joints needed")).toHaveValue("31");
  await expect(form).toContainText(
    "Suggested: 1,200 ft from surface over 41 ft joints, plus 5% spare.",
  );
  await expect(form.getByRole("button", { name: "Save need" })).toBeEnabled();
});

test("the public pipe demo shows needs, stock and the tally sheet, and exports both workbooks", async ({
  page,
  request,
}) => {
  await page.goto("/demo/tubulars");
  await expect(page.getByRole("region", { name: "Shortages", exact: true })).toContainText(
    "Order 33 joints",
  );
  await expect(page.getByRole("region", { name: "Add a need" })).toHaveCount(0);
  const sheet = page.getByRole("article", { name: "Tally sheet" });
  await expect(sheet).toContainText(
    'Running tally: 9-5/8" intermediate casing',
  );
  await expect(sheet.getByRole("row").nth(1)).toContainText("4,998.35");
  await expect(sheet).toContainText("Left to run18.98 ft");

  for (const url of [
    "/api/v1/demo/tubulars/export",
    "/api/v1/demo/tally/export",
  ]) {
    const res = await request.get(url);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("spreadsheetml");
    expect((await res.body()).subarray(0, 2).toString()).toBe("PK");
  }
});

test("pipe exports and the tally sheet need a signed-in member", async ({
  request,
}) => {
  expect(
    (
      await request.get("/api/v1/tubulars/export", { maxRedirects: 0 })
    ).status(),
  ).toBeGreaterThanOrEqual(300);
  expect(
    (
      await request.get(
        "/api/v1/wells/00000000-0000-4000-8000-000000000001/tallies/00000000-0000-4000-c000-000000000001/export",
        { maxRedirects: 0 },
      )
    ).status(),
  ).toBeGreaterThanOrEqual(300);
});
