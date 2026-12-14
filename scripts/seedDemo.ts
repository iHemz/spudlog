/**
 * Loads the demo company and the demo well into Supabase, from the same data
 * as the public /demo page. Idempotent: the demo rows have fixed ids, so
 * running it again updates them instead of duplicating.
 *
 *   pnpm db:seed                       # demo company and well
 *   pnpm db:seed you@example.com       # also make that existing user its admin
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (see .env.example).
 * The secret key bypasses RLS, so this runs only from a developer machine.
 */
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { demoWell } from "../src/lib/drilling/demoWell";

// Same files Next.js reads; .env.local wins over .env.
for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local or .env");
  process.exit(1);
}

const db = createClient(url, serviceKey, { auth: { persistSession: false } });
const COMPANY_ID = "00000000-0000-4000-8000-00000000c0de";

async function upsert(table: string, rows: object[]) {
  if (rows.length === 0) return;
  const { error } = await db.from(table).upsert(rows);
  if (error) throw new Error(`${table}: ${error.message}`);
  console.log(`  ${table}: ${rows.length}`);
}

async function main() {
  const d = demoWell();
  const company_id = COMPANY_ID;
  console.log("Seeding the demo company…");

  await upsert("companies", [{ id: COMPANY_ID, name: "Demo Drilling Co." }]);
  await upsert("wells", [
    {
      id: d.well.id,
      company_id,
      name: d.well.name,
      field: d.well.field,
      rig: d.well.rig,
      spud_date: d.well.spudDate,
      planned_td_ft: d.well.plannedTdFt,
      status: d.well.status,
    },
  ]);
  await upsert(
    "hole_sections",
    d.sections.map((s) => ({
      id: s.id,
      company_id,
      well_id: s.wellId,
      size_in: s.sizeIn,
      planned_start_ft: s.plannedStartFt,
      planned_end_ft: s.plannedEndFt,
      casing_size_in: s.casingSizeIn,
      planned_days: s.plannedDays,
    })),
  );
  // Plan points have no fixed ids: replace the well's plan wholesale.
  await db.from("plan_points").delete().eq("well_id", d.well.id);
  await upsert(
    "plan_points",
    d.plan.map((p) => ({
      company_id,
      well_id: d.well.id,
      day: p.day,
      planned_depth_ft: p.plannedDepthFt,
    })),
  );
  await upsert(
    "daily_reports",
    d.reports.map((r) => ({
      id: r.id,
      company_id,
      well_id: r.wellId,
      report_date: r.reportDate,
      depth_0600_ft: r.depth0600Ft,
      footage_ft: r.footageFt,
      section_id: r.sectionId,
      mud_weight_ppg: r.mudWeightPpg,
      losses_bbl: r.lossesBbl,
      bit_bha: r.bitBha,
      remarks: r.remarks,
    })),
  );
  await upsert(
    "report_activities",
    d.activities.map((a) => ({
      id: a.id,
      company_id,
      report_id: a.reportId,
      line_no: Number(a.id.slice(-2)) + 1,
      from_time: a.fromTime,
      to_time: a.toTime,
      hours: a.hours,
      code: a.code,
      description: a.description,
    })),
  );
  await upsert(
    "npt_events",
    d.nptEvents.map((e) => ({
      id: e.id,
      company_id,
      well_id: e.wellId,
      report_id: e.reportId,
      start_at: e.startAt,
      end_at: e.endAt,
      hours: e.hours,
      category: e.category,
      vendor: e.vendor,
      description: e.description,
    })),
  );

  const adminEmail = process.argv[2];
  if (adminEmail) {
    const { data, error } = await db.auth.admin.listUsers();
    if (error) throw error;
    const user = data.users.find((u) => u.email === adminEmail);
    if (!user) throw new Error(`No user ${adminEmail}: sign up in the app first.`);
    await upsert("profiles", [{ id: user.id, company_id, full_name: "", role: "admin" }]);
  }
  console.log("Done.");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
