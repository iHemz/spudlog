/**
 * Runs every migration in an in-process Postgres (PGlite, no Docker) with
 * stand-ins for Supabase's auth schema, then checks tenancy, roles and the
 * offline-sync RPC. If a policy or constraint regresses, this fails in CI.
 */
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const MIGRATIONS = join(__dirname, "..", "migrations");
const ALICE = "11111111-1111-4111-8111-111111111111"; // admin, company A
const BOB = "22222222-2222-4222-8222-222222222222"; // admin, company B
const VERA = "33333333-3333-4333-8333-333333333333"; // viewer, company A

let db: PGlite;
let companyA: string;
let wellA: string;

/** Runs a query as a signed-in user, the way PostgREST does. */
async function as<T = Record<string, unknown>>(user: string, sql: string, params?: unknown[]) {
  await db.exec(
    `set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false);`,
  );
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role;");
  }
}

const report = (over: Record<string, unknown> = {}) => ({
  id: "44444444-4444-4444-8444-444444444444",
  well_id: wellA,
  report_date: "2026-12-01",
  depth_0600_ft: 600,
  footage_ft: 600,
  client_updated_at: "2026-12-01T06:10:00Z",
  ...over,
});
const lines = [
  { from_time: "06:00", to_time: "00:00", hours: 18, code: "drilling" },
  { from_time: "00:00", to_time: "06:00", hours: 6, code: "other" },
];
const sync = async (user: string, r: object) =>
  (
    await as<{ r: string }>(user, "select public.upsert_daily_report($1::jsonb, $2::jsonb) as r", [
      JSON.stringify(r),
      JSON.stringify(lines),
    ])
  )[0].r;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated;
  `);
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(join(MIGRATIONS, file), "utf8"));
  }
  // No grants here on purpose: like a new Supabase project, the API roles get
  // only what the migrations grant, so a missing grant fails these tests.
  await db.exec(`
    insert into auth.users values ('${ALICE}', 'a@x'), ('${BOB}', 'b@x'), ('${VERA}', 'v@x');
  `);

  companyA = (await as<{ id: string }>(ALICE, "select public.bootstrap_company('Alpha') as id"))[0].id;
  await as(BOB, "select public.bootstrap_company('Bravo')");
  await db.exec(
    `insert into public.profiles (id, company_id, role) values ('${VERA}', '${companyA}', 'viewer')`,
  );
  wellA = (
    await as<{ id: string }>(
      ALICE,
      "insert into public.wells (company_id, name) values ($1, 'A-1') returning id",
      [companyA],
    )
  )[0].id;
}, 60_000);

describe("offline sync RPC", () => {
  it("creates, ignores replays and older edits, applies newer ones", async () => {
    expect(await sync(ALICE, report())).toBe("created");
    expect(await sync(ALICE, report())).toBe("stale");
    expect(
      await sync(ALICE, report({ depth_0600_ft: 650, client_updated_at: "2026-12-01T07:00:00Z" })),
    ).toBe("updated");
    expect(
      await sync(ALICE, report({ depth_0600_ft: 1, client_updated_at: "2026-12-01T06:30:00Z" })),
    ).toBe("stale");

    const [row] = await as<{ depth: string; n: number }>(
      ALICE,
      "select depth_0600_ft::text as depth, (select count(*)::int from public.report_activities) as n from public.daily_reports",
    );
    expect(row).toEqual({ depth: "650.0", n: 2 });
  });

  it("refuses a second report for the same well and day", async () => {
    await expect(
      sync(ALICE, report({ id: "77777777-7777-4777-8777-777777777777" })),
    ).rejects.toThrow(/daily_reports_well_id_report_date_key/);
  });
});

describe("tenancy", () => {
  it("hides another company's rows", async () => {
    expect(await as(BOB, "select id from public.wells")).toEqual([]);
    expect(await as(BOB, "select id from public.daily_reports")).toEqual([]);
    expect(await as(BOB, "update public.wells set name = 'x' returning id")).toEqual([]);
  });

  it("refuses writes into another company", async () => {
    await expect(
      as(BOB, "insert into public.wells (company_id, name) values ($1, 'x')", [companyA]),
    ).rejects.toThrow(/row-level security/);
    await expect(
      sync(BOB, report({ id: "55555555-5555-4555-8555-555555555555", report_date: "2026-12-02" })),
    ).rejects.toThrow(/foreign key/);
  });
});

describe("privileges", () => {
  it("gives signed-out visitors no access to any table", async () => {
    await db.exec("set role anon;");
    try {
      await expect(db.query("select id from public.wells")).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec("reset role;");
    }
  });

  it("lets the secret key's role read everything", async () => {
    await db.exec("set role service_role;");
    try {
      const rows = (await db.query("select id from public.companies")).rows;
      expect(rows).toHaveLength(2);
    } finally {
      await db.exec("reset role;");
    }
  });
});

describe("roles", () => {
  it("lets a viewer read but not write", async () => {
    expect(await as(VERA, "select id from public.daily_reports")).toHaveLength(1);
    await expect(
      sync(VERA, report({ id: "66666666-6666-4666-8666-666666666666", report_date: "2026-12-03" })),
    ).rejects.toThrow(/not allowed/);
  });

  it("lets a user bootstrap only one company", async () => {
    await expect(as(ALICE, "select public.bootstrap_company('again')")).rejects.toThrow(
      /already belongs/,
    );
  });
});
