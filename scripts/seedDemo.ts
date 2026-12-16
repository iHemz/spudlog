/**
 * Loads the demo company, the demo well, its costs and its pipe into Supabase, from the same data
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
import { demoCosts, DEMO_FX_RATE, DEMO_WARN_PCT } from "../src/lib/costs/demoCosts";
import { demoWell } from "../src/lib/drilling/demoWell";
import { demoTubulars } from "../src/lib/tubulars/demoTubulars";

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

  // Costs: AFE, vendors, contracts and cost lines (amount is generated).
  const c = demoCosts();
  await upsert("well_settings", [
    { well_id: d.well.id, company_id, fx_rate_usd_ngn: DEMO_FX_RATE, overrun_warn_pct: DEMO_WARN_PCT },
  ]);
  // AFE lines have no fixed ids: replace the well's AFE wholesale.
  await db.from("afe_lines").delete().eq("well_id", d.well.id);
  await upsert(
    "afe_lines",
    c.afe.map((l) => ({
      company_id,
      well_id: d.well.id,
      bucket: l.bucket,
      section_id: l.sectionId,
      budget_amount: l.budgetAmount,
      currency: l.currency,
    })),
  );
  await upsert(
    "vendors",
    c.vendors.map((v) => ({ id: v.id, company_id, name: v.name, service_type: v.serviceType })),
  );
  await upsert(
    "contracts",
    c.contracts.map((k) => ({
      id: k.id,
      company_id,
      vendor_id: k.vendorId,
      well_id: k.wellId,
      bucket: k.bucket,
      description: k.description,
      day_rate: k.dayRate,
      standby_rate: k.standbyRate,
      unit_rates: k.unitRates,
      contract_value: k.contractValue,
      currency: k.currency,
      start_date: k.startDate,
      end_date: k.endDate,
    })),
  );
  await upsert(
    "cost_lines",
    c.lines.map((l) => ({
      id: l.id,
      company_id,
      well_id: l.wellId,
      vendor_id: l.vendorId,
      contract_id: l.contractId,
      report_id: l.reportId,
      cost_date: l.costDate,
      bucket: l.bucket,
      section_id: l.sectionId,
      description: l.description,
      rate_item: l.rateItem,
      quantity: l.quantity,
      rate: l.rate,
      currency: l.currency,
      status: l.status,
      ticket_ref: l.ticketRef,
      source: l.source,
    })),
  );

  // Pipe: catalogue, the yard and vendor, movements, Demo-7's tally and needs.
  const t = demoTubulars();
  await upsert(
    "items",
    t.items.map((i) => ({
      id: i.id,
      company_id,
      type: i.type,
      od_in: i.odIn,
      weight_lbft: i.weightLbft,
      grade: i.grade,
      connection: i.connection,
      range: i.range,
      description: i.description,
      standard_name: i.standardName,
    })),
  );
  await upsert(
    "locations",
    t.locations.map((l) => ({ id: l.id, company_id, name: l.name, kind: l.kind, well_id: l.wellId })),
  );
  await upsert(
    "movements",
    t.movements.map((m) => ({
      id: m.id,
      company_id,
      item_id: m.itemId,
      from_location_id: m.fromLocationId,
      to_location_id: m.toLocationId,
      kind: m.kind,
      joints: m.joints,
      length_ft: m.lengthFt,
      moved_on: m.movedOn,
      reference: m.reference,
      note: m.note,
      tally_id: m.tallyId,
    })),
  );
  await upsert("tallies", [
    {
      id: t.tally.id,
      company_id,
      well_id: t.tally.wellId,
      section_id: t.tally.sectionId,
      string_name: t.tally.stringName,
      target_shoe_ft: t.tally.targetShoeFt,
      target_hanger_ft: t.tally.targetHangerFt,
      rkb_elevation_ft: t.tally.rkbElevationFt,
      status: t.tally.status,
      run_on: t.tally.runOn,
      client_updated_at: t.tally.clientUpdatedAt,
    },
  ]);
  await db.from("tally_lines").delete().eq("tally_id", t.tally.id);
  await upsert(
    "tally_lines",
    t.tally.lines.map((l, i) => ({
      id: l.id,
      company_id,
      tally_id: t.tally.id,
      position: i + 1,
      item_id: l.itemId,
      joint_no: l.jointNo,
      measured_length_ft: l.lengthFt,
      kind: l.kind,
      note: l.note,
    })),
  );
  await upsert(
    "string_needs",
    t.needs.map((n) => ({
      id: n.id,
      company_id,
      well_id: n.wellId,
      section_id: n.sectionId,
      item_id: n.itemId,
      joints_needed: n.jointsNeeded,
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
