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

  it("lets signed-out visitors run none of the helper functions", async () => {
    await db.exec("set role anon;");
    try {
      for (const fn of ["current_company_id()", "current_app_role()", "can_write()", "is_cost_bucket('rig')"]) {
        await expect(db.query(`select public.${fn}`)).rejects.toThrow(/permission denied/);
      }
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

describe("well setup RPC", () => {
  const create = (user: string, name: string, plan: object[]) =>
    as<{ id: string }>(user, "select public.create_well($1::jsonb, $2::jsonb, $3::jsonb) as id", [
      JSON.stringify({ name, field: "North", rig: "R-9", spud_date: "2027-01-10", planned_td_ft: 8000 }),
      JSON.stringify([
        { size_in: 12.25, planned_start_ft: 0, planned_end_ft: 3000, casing_size_in: 9.625, planned_days: 6 },
        { size_in: 8.5, planned_start_ft: 3000, planned_end_ft: 8000, casing_size_in: null, planned_days: 9 },
      ]),
      JSON.stringify(plan),
    ]);

  it("creates the well, its sections and its plan in the caller's company", async () => {
    const [{ id }] = await create(ALICE, "A-2", [
      { day: 0, planned_depth_ft: 0 },
      { day: 15, planned_depth_ft: 8000 },
    ]);
    const [row] = await as<{ company_id: string; sections: number; points: number }>(
      ALICE,
      `select company_id,
              (select count(*)::int from public.hole_sections where well_id = $1) as sections,
              (select count(*)::int from public.plan_points where well_id = $1) as points
         from public.wells where id = $1`,
      [id],
    );
    expect(row).toEqual({ company_id: companyA, sections: 2, points: 2 });
  });

  it("saves nothing when any part fails", async () => {
    await expect(
      create(ALICE, "A-3", [
        { day: 0, planned_depth_ft: 0 },
        { day: 0, planned_depth_ft: 10 },
      ]),
    ).rejects.toThrow(/plan_points_well_id_day_key/);
    expect(await as(ALICE, "select id from public.wells where name = 'A-3'")).toEqual([]);
  });

  it("refuses viewers and duplicate names", async () => {
    await expect(create(VERA, "A-4", [])).rejects.toThrow(/not allowed/);
    await expect(create(ALICE, "A-2", [])).rejects.toThrow(/wells_company_id_name_key/);
  });
});

describe("save_daily_report RPC", () => {
  const id = "88888888-8888-4888-8888-888888888888";
  const npt = (hours: number) => [
    {
      start_at: "2026-12-04T10:00:00Z",
      end_at: "2026-12-04T12:00:00Z",
      hours,
      category: "equipment",
      vendor: " Atlas ",
      description: "top drive",
    },
  ];
  const save = (user: string, r: object, events: object[]) =>
    as<{ r: string }>(user, "select public.save_daily_report($1::jsonb, $2::jsonb, $3::jsonb) as r", [
      JSON.stringify(r),
      JSON.stringify(lines),
      JSON.stringify(events),
    ]).then((rows) => rows[0].r);
  const events = () =>
    as<{ hours: string; vendor: string }>(
      ALICE,
      "select hours::text, vendor from public.npt_events where report_id = $1",
      [id],
    );

  it("saves NPT with the report and replaces it on a newer edit", async () => {
    const r = report({ id, report_date: "2026-12-05", client_updated_at: "2026-12-05T06:10:00Z" });
    expect(await save(ALICE, r, npt(2))).toBe("created");
    expect(await events()).toEqual([{ hours: "2.00", vendor: "Atlas" }]);

    expect(await save(ALICE, { ...r, client_updated_at: "2026-12-05T07:00:00Z" }, npt(1.5))).toBe("updated");
    expect(await events()).toEqual([{ hours: "1.50", vendor: "Atlas" }]);
  });

  it("leaves NPT alone when the edit is stale", async () => {
    const r = report({ id, report_date: "2026-12-05", client_updated_at: "2026-12-05T06:30:00Z" });
    expect(await save(ALICE, r, [])).toBe("stale");
    expect(await events()).toHaveLength(1);
  });

  it("refuses viewers", async () => {
    await expect(
      save(VERA, report({ id: "99999999-9999-4999-8999-999999999999", report_date: "2026-12-06" }), []),
    ).rejects.toThrow(/not allowed/);
  });
});

describe("team invitations", () => {
  const CARL = "c0000000-0000-4000-8000-00000000000c"; // no company yet
  const DORA = "d0000000-0000-4000-8000-00000000000d"; // no company yet
  let token: string;

  const invite = (user: string, email: string, extra = "") =>
    as<{ token: string }>(
      user,
      `insert into public.invitations (company_id, email, role${extra ? ", expires_at" : ""})
       values ($1, $2, 'engineer'${extra ? `, ${extra}` : ""}) returning token`,
      [companyA, email],
    );
  const asAnon = async (sql: string, params: unknown[]) => {
    await db.exec("set role anon;");
    try {
      return (await db.query(sql, params)).rows;
    } finally {
      await db.exec("reset role;");
    }
  };

  beforeAll(async () => {
    await db.exec(`insert into auth.users values ('${CARL}', 'Carl@X'), ('${DORA}', 'd@x')`);
    [{ token }] = await invite(ALICE, "carl@x");
  });

  it("lets only the company's admins see and create invitations", async () => {
    expect(await as(ALICE, "select email from public.invitations")).toEqual([{ email: "carl@x" }]);
    expect(await as(VERA, "select email from public.invitations")).toEqual([]);
    expect(await as(BOB, "select email from public.invitations")).toEqual([]);
    await expect(invite(VERA, "x@x")).rejects.toThrow(/row-level security/);
    await expect(invite(BOB, "x@x")).rejects.toThrow(/row-level security/);
  });

  it("shows a join link's company and role to anyone holding the token", async () => {
    expect(await asAnon("select company_name, email, role from public.invitation_preview($1)", [token])).toEqual([
      { company_name: "Alpha", email: "carl@x", role: "engineer" },
    ]);
    expect(await asAnon("select * from public.invitation_preview($1)", [crypto.randomUUID()])).toEqual([]);
  });

  it("refuses someone signed in with a different email", async () => {
    await expect(as(DORA, "select public.accept_invitation($1)", [token])).rejects.toThrow(/different email/);
  });

  it("lists the invitation for the invited user and lets them join once", async () => {
    expect(await as(CARL, "select company_name, role from public.my_invitations()")).toEqual([
      { company_name: "Alpha", role: "engineer" },
    ]);
    await as(CARL, "select public.accept_invitation($1, 'Carl')", [token]);
    expect(await as(CARL, "select company_id, role, full_name from public.profiles where id = $1", [CARL])).toEqual([
      { company_id: companyA, role: "engineer", full_name: "Carl" },
    ]);
    expect(await as(CARL, "select id from public.wells")).not.toEqual([]); // sees Alpha's wells
    expect((await as<{ email: string }>(ALICE, "select email from public.company_members()")).map((m) => m.email).sort()).toEqual(
      ["Carl@X", "a@x", "v@x"],
    );
    expect(await as(BOB, "select email from public.company_members()")).toEqual([{ email: "b@x" }]);
    expect(await asAnon("select * from public.invitation_preview($1)", [token])).toEqual([]);
    await expect(as(CARL, "select public.accept_invitation($1)", [token])).rejects.toThrow(/already belongs/);
  });

  it("ignores expired invitations", async () => {
    const [{ token: old }] = await invite(ALICE, "d@x", "now() - interval '1 day'");
    expect(await as(DORA, "select * from public.my_invitations()")).toEqual([]);
    await expect(as(DORA, "select public.accept_invitation($1)", [old])).rejects.toThrow(/expired/);
  });

  it("lets admins change roles and remove colleagues, but not themselves", async () => {
    await as(ALICE, "select public.set_member_role($1, 'viewer')", [CARL]);
    expect(await as(ALICE, "select role from public.profiles where id = $1", [CARL])).toEqual([{ role: "viewer" }]);
    await expect(as(ALICE, "select public.set_member_role($1, 'viewer')", [ALICE])).rejects.toThrow(/your own role/);
    await expect(as(VERA, "select public.set_member_role($1, 'admin')", [CARL])).rejects.toThrow(/only admins/);
    await expect(as(BOB, "select public.remove_member($1)", [CARL])).rejects.toThrow(/no such member/);
    await expect(as(ALICE, "select public.remove_member($1)", [ALICE])).rejects.toThrow(/remove yourself/);

    await as(ALICE, "select public.remove_member($1)", [CARL]);
    expect(await as(CARL, "select id from public.wells")).toEqual([]);
  });
});

describe("cost tracker", () => {
  const COSTA = "e0000000-0000-4000-8000-00000000000e"; // cost role, company A
  let vendor: string;

  beforeAll(async () => {
    await db.exec(`insert into auth.users values ('${COSTA}', 'c@x')`);
    await db.exec(`insert into public.profiles (id, company_id, role) values ('${COSTA}', '${companyA}', 'cost')`);
  });

  it("lets the cost role read drilling data but not change it", async () => {
    const names = async () => (await as<{ name: string }>(COSTA, "select name from public.wells order by name")).map((w) => w.name);
    const before = await names();
    expect(before).toContain("A-1");
    await expect(
      as(COSTA, "insert into public.wells (company_id, name) values ($1, 'C-1')", [companyA]),
    ).rejects.toThrow(/row-level security/);
    await as(COSTA, "update public.wells set name = 'X'"); // RLS: matches no rows
    expect(await names()).toEqual(before);
  });

  it("lets cost users and admins record costs, not viewers or other companies", async () => {
    [{ id: vendor }] = await as<{ id: string }>(
      COSTA,
      "insert into public.vendors (company_id, name, service_type) values ($1, 'Atlas Rig Services', 'rig') returning id",
      [companyA],
    );
    await expect(
      as(VERA, "insert into public.vendors (company_id, name) values ($1, 'V')", [companyA]),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as(BOB, "insert into public.cost_lines (company_id, well_id, cost_date, bucket, rate) values ($1, $2, '2026-12-01', 'rig', 1)", [companyA, wellA]),
    ).rejects.toThrow(/row-level security/);
    expect(await as(BOB, "select id from public.vendors")).toEqual([]);
    expect(await as(VERA, "select name from public.vendors")).toEqual([{ name: "Atlas Rig Services" }]);
  });

  it("refuses a second vendor with the same name, whatever the case", async () => {
    await expect(
      as(ALICE, "insert into public.vendors (company_id, name) values ($1, ' atlas rig services ')", [companyA]),
    ).rejects.toThrow(/vendors_name_idx/);
  });

  it("works out each line's amount as quantity x rate, and checks buckets", async () => {
    const [line] = await as<{ amount: string }>(
      COSTA,
      `insert into public.cost_lines (company_id, well_id, vendor_id, cost_date, bucket, rate_item, quantity, rate, currency)
       values ($1, $2, $3, '2026-12-01', 'rig', 'day', 0.75, 18000, 'USD') returning amount`,
      [companyA, wellA, vendor],
    );
    expect(line.amount).toBe("13500.00");
    // 20 h of a day: 8 decimals keep it exact to the cent.
    const [part] = await as<{ amount: string; quantity: string }>(
      COSTA,
      `insert into public.cost_lines (company_id, well_id, cost_date, bucket, quantity, rate)
       values ($1, $2, '2026-12-01', 'rig', 0.83333333, 18000) returning amount, quantity`,
      [companyA, wellA],
    );
    expect(part).toEqual({ amount: "15000.00", quantity: "0.83333333" });
    await expect(
      as(COSTA, "insert into public.cost_lines (company_id, well_id, cost_date, bucket, rate, amount) values ($1, $2, '2026-12-01', 'rig', 1, 99)", [companyA, wellA]),
    ).rejects.toThrow(/non-DEFAULT value into column "amount"/);
    await expect(
      as(COSTA, "insert into public.cost_lines (company_id, well_id, cost_date, bucket, rate) values ($1, $2, '2026-12-01', 'catering', 1)", [companyA, wellA]),
    ).rejects.toThrow(/check/);
    await expect(
      as(COSTA, "insert into public.cost_lines (company_id, well_id, cost_date, bucket, rate, source) values ($1, $2, '2026-12-01', 'rig', 1, 'ddr')", [companyA, wellA]),
    ).rejects.toThrow(/check/);
  });

  it("saves a whole AFE and its settings in one call, replacing the last one", async () => {
    const save = (user: string, lines: object[], fx: number | null = 1500) =>
      as(user, "select public.save_afe($1, $2::jsonb, $3, 85)", [wellA, JSON.stringify(lines), fx]);
    await save(COSTA, [
      { bucket: "rig", budget_amount: 450000, currency: "USD" },
      { bucket: "mud", budget_amount: 90000000 },
    ]);
    await save(COSTA, [{ bucket: "rig", budget_amount: 500000, currency: "USD" }]);
    expect(await as(VERA, "select bucket, budget_amount, currency from public.afe_lines")).toEqual([
      { bucket: "rig", budget_amount: "500000.00", currency: "USD" },
    ]);
    expect(await as(VERA, "select fx_rate_usd_ngn, overrun_warn_pct from public.well_settings")).toEqual([
      { fx_rate_usd_ngn: "1500.0000", overrun_warn_pct: "85.00" },
    ]);
    await expect(save(VERA, [])).rejects.toThrow(/row-level security/);
    await expect(save(BOB, [])).rejects.toThrow(/well not found/);
    await expect(save(COSTA, [{ bucket: "rig", budget_amount: 1 }, { bucket: "rig", budget_amount: 2 }])).rejects.toThrow(/duplicate key/);
  });

  it("lets an admin give someone the cost role", async () => {
    await as(ALICE, "select public.set_member_role($1, 'viewer')", [COSTA]);
    await as(ALICE, "select public.set_member_role($1, 'cost')", [COSTA]);
    expect(await as(ALICE, "select role from public.profiles where id = $1", [COSTA])).toEqual([{ role: "cost" }]);
  });

  it("keeps a contract's cost lines, unlinked, when the contract is deleted", async () => {
    const [{ id: contract }] = await as<{ id: string }>(
      COSTA,
      `insert into public.contracts (company_id, vendor_id, well_id, bucket, day_rate, unit_rates, currency)
       values ($1, $2, $3, 'rig', 18000, '{"rig move": 120000}', 'USD') returning id`,
      [companyA, vendor, wellA],
    );
    await as(
      COSTA,
      `insert into public.cost_lines (company_id, well_id, vendor_id, contract_id, cost_date, bucket, rate_item, rate, currency, ticket_ref, source)
       values ($1, $2, $3, $4, '2026-12-03', 'rig', 'rig move', 120000, 'USD', 'ATL-0414', 'import')`,
      [companyA, wellA, vendor, contract],
    );
    await expect(
      as(COSTA, "insert into public.contracts (company_id, vendor_id, well_id, bucket, unit_rates) values ($1, $2, $3, 'rig', '[]')", [companyA, vendor, wellA]),
    ).rejects.toThrow(/check constraint/);
    await as(COSTA, "delete from public.contracts where id = $1", [contract]);
    const rows = await as<{ contract_id: string | null; vendor_id: string }>(COSTA, "select contract_id, vendor_id from public.cost_lines where ticket_ref = 'ATL-0414'");
    expect(rows).toEqual([{ contract_id: null, vendor_id: vendor }]);
  });
});

describe("tubulars", () => {
  const MATT = "f0000000-0000-4000-8000-00000000000f"; // materials role, company A
  let item: string;
  let yard: string;
  let wellLoc: string;

  const addItem = (user: string, name: string, company = companyA) =>
    as<{ id: string }>(
      user,
      `insert into public.items (company_id, type, od_in, weight_lbft, grade, connection, range, standard_name)
       values ($1, 'casing', 9.625, 47, 'L80', 'BTC', 'R3', $2) returning id`,
      [company, name],
    );

  beforeAll(async () => {
    await db.exec(`insert into auth.users values ('${MATT}', 'm@x')`);
    await db.exec(`insert into public.profiles (id, company_id, role) values ('${MATT}', '${companyA}', 'materials')`);
  });

  it("lets materials users keep the catalogue, not viewers, cost users or other companies", async () => {
    [{ id: item }] = await addItem(MATT, '9-5/8" 47 lb/ft L80 BTC casing, R3');
    await expect(addItem(VERA, "V")).rejects.toThrow(/row-level security/);
    await expect(addItem("e0000000-0000-4000-8000-00000000000e", "C")).rejects.toThrow(/row-level security/);
    await expect(addItem(BOB, "B")).rejects.toThrow(/row-level security/);
    expect(await as(BOB, "select id from public.items")).toEqual([]);
    expect((await as(VERA, "select id from public.items")).length).toBe(1);
  });

  it("lets the materials role read drilling data and costs but not change them", async () => {
    expect((await as(MATT, "select name from public.wells")).map((w) => w.name)).toContain("A-1");
    expect((await as(MATT, "select name from public.vendors")).length).toBeGreaterThan(0);
    await expect(
      as(MATT, "insert into public.wells (company_id, name) values ($1, 'M-1')", [companyA]),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as(MATT, "insert into public.vendors (company_id, name) values ($1, 'M')", [companyA]),
    ).rejects.toThrow(/row-level security/);
  });

  it("refuses a second item with the same name, whatever the case or spacing", async () => {
    await expect(addItem(MATT, ' 9-5/8" 47 LB/FT l80 btc CASING, r3 ')).rejects.toThrow(/duplicate key/);
  });

  it("ties a well location to its well, once", async () => {
    [{ id: yard }] = await as<{ id: string }>(MATT, "insert into public.locations (company_id, name, kind) values ($1, 'Onne yard', 'yard') returning id", [companyA]);
    [{ id: wellLoc }] = await as<{ id: string }>(
      MATT,
      "insert into public.locations (company_id, name, kind, well_id) values ($1, 'A-1', 'well', $2) returning id",
      [companyA, wellA],
    );
    await expect(as(MATT, "insert into public.locations (company_id, name, kind) values ($1, 'No well', 'well')", [companyA])).rejects.toThrow(/check constraint/);
    await expect(
      as(MATT, "insert into public.locations (company_id, name, kind, well_id) values ($1, 'A-1 again', 'well', $2)", [companyA, wellA]),
    ).rejects.toThrow(/duplicate key/);
  });

  it("checks each kind of movement has the right ends", async () => {
    const move = (kind: string, from: string | null, to: string | null, note = "") =>
      as(
        MATT,
        `insert into public.movements (company_id, item_id, from_location_id, to_location_id, kind, joints, length_ft, moved_on, note)
         values ($1, $2, $3, $4, $5, 10, 412.5, '2026-12-20', $6)`,
        [companyA, item, from, to, kind, note],
      );
    await move("receipt", null, yard);
    await move("transfer", yard, wellLoc);
    await expect(move("receipt", yard, null)).rejects.toThrow(/check constraint/);
    await expect(move("transfer", yard, yard)).rejects.toThrow(/check constraint/);
    await expect(move("correction", null, yard)).rejects.toThrow(/check constraint/); // needs a reason
    await move("correction", null, yard, "Recount after inspection");
    await expect(move("run", wellLoc, null)).rejects.toThrow(/check constraint/); // needs its tally
  });

  it("keeps an item that stock or a tally still uses", async () => {
    await expect(as(MATT, "delete from public.items where id = $1", [item])).rejects.toThrow(/foreign key/);
  });

  it("deletes a tally's lines with it, and orders lines uniquely", async () => {
    const [{ id: tally }] = await as<{ id: string }>(
      MATT,
      "insert into public.tallies (company_id, well_id, string_name, target_shoe_ft) values ($1, $2, '9-5/8\" casing', 6500) returning id",
      [companyA, wellA],
    );
    const line = (position: number) =>
      as(MATT, "insert into public.tally_lines (company_id, tally_id, position, item_id, measured_length_ft) values ($1, $2, $3, $4, 41.2)", [companyA, tally, position, item]);
    await line(1);
    await expect(line(1)).rejects.toThrow(/duplicate key/);
    await expect(as(MATT, "update public.tallies set status = 'run' where id = $1", [tally])).rejects.toThrow(/check constraint/); // needs run_on
    await as(MATT, "delete from public.tallies where id = $1", [tally]);
    expect(await as(MATT, "select id from public.tally_lines")).toEqual([]);
  });

  it("saves a tally from the device: replays are stale, older edits lose, lines keep their order", async () => {
    const id = "c0000000-0000-4000-8000-000000000001";
    const save = (user: string, at: string, lengths: number[], name = "9-5/8 casing") =>
      as<{ r: string }>(user, "select public.save_tally($1::jsonb, $2::jsonb) as r", [
        JSON.stringify({ id, well_id: wellA, string_name: name, target_shoe_ft: 6000, client_updated_at: at }),
        JSON.stringify(lengths.map((len, i) => ({ id: `c1000000-0000-4000-8000-00000000000${i}`, item_id: item, joint_no: String(i + 1), measured_length_ft: len, kind: "joint" }))),
      ]).then((rows) => rows[0].r);
    expect(await save(MATT, "2026-12-21T08:00:00Z", [41.2, 40.8])).toBe("created");
    expect(await save(MATT, "2026-12-21T08:00:00Z", [41.2, 40.8])).toBe("stale");
    expect(await save(MATT, "2026-12-21T09:00:00Z", [40.8, 41.2, 42])).toBe("updated");
    expect(await save(MATT, "2026-12-21T08:30:00Z", [1])).toBe("stale");
    expect(await as(MATT, "select position, measured_length_ft::float as len from public.tally_lines where tally_id = $1 order by position", [id])).toEqual([
      { position: 1, len: 40.8 },
      { position: 2, len: 41.2 },
      { position: 3, len: 42 },
    ]);
    await expect(save(VERA, "2026-12-21T10:00:00Z", [40])).rejects.toThrow(/not allowed/);
    await expect(save(BOB, "2026-12-21T10:00:00Z", [40])).rejects.toThrow(/not allowed|row-level security|violates/);
  });

  it("runs a tally off the well's stock, locks it, and reopens it", async () => {
    const id = "c0000000-0000-4000-8000-000000000001";
    const held = () =>
      as<{ joints: number }>(
        MATT,
        "select coalesce(sum(case when to_location_id = $1 then joints else -joints end), 0)::int as joints from public.movements where (to_location_id = $1 or from_location_id = $1) and item_id = $2",
        [wellLoc, item],
      ).then((r) => r[0].joints);
    const before = await held();
    await as(MATT, "select public.run_tally($1, '2026-12-22')", [id]);
    expect(await held()).toBe(before - 3);
    expect(await as(MATT, "select status, run_on::text from public.tallies where id = $1", [id])).toEqual([{ status: "run", run_on: "2026-12-22" }]);
    await expect(as(MATT, "select public.run_tally($1, '2026-12-22')", [id])).rejects.toThrow(/already marked as run/);
    await expect(
      as(MATT, "select public.save_tally($1::jsonb, '[]'::jsonb)", [JSON.stringify({ id, well_id: wellA, string_name: "x", client_updated_at: "2027-01-01T00:00:00Z" })]),
    ).rejects.toThrow(/reopen it/);
    await as(MATT, "select public.reopen_tally($1)", [id]);
    expect(await held()).toBe(before);
    expect(await as(MATT, "select status from public.tallies where id = $1", [id])).toEqual([{ status: "draft" }]);
  });

  it("lets an admin give someone the materials role, and invite one", async () => {
    await as(ALICE, "select public.set_member_role($1, 'viewer')", [MATT]);
    await as(ALICE, "select public.set_member_role($1, 'materials')", [MATT]);
    expect(await as(ALICE, "select role from public.profiles where id = $1", [MATT])).toEqual([{ role: "materials" }]);
    await as(ALICE, "insert into public.invitations (company_id, email, role) values ($1, 'store@x', 'materials')", [companyA]);
  });
});
