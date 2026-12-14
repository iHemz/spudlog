import "server-only";
import type {
  ActivityCode,
  DailyReport,
  NptCategory,
  Well,
  WellData,
  WellStatus,
} from "@/lib/drilling/types";
import { withFootage } from "@/lib/drilling/calc";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * Reads wells for the signed-in member. RLS limits every query to their
 * company, so no company filter appears here. Rows come back snake_case and
 * are mapped to the camelCase domain types the calculations use.
 */

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v);
const numOrNull = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const str = (v: unknown) => (typeof v === "string" ? v : "");

function toWell(r: Row): Well {
  return {
    id: str(r.id),
    name: str(r.name),
    field: str(r.field),
    rig: str(r.rig),
    spudDate: str(r.spud_date),
    plannedTdFt: num(r.planned_td_ft),
    status: r.status as WellStatus,
  };
}

function toReport(r: Row): DailyReport {
  return {
    id: str(r.id),
    wellId: str(r.well_id),
    reportDate: str(r.report_date),
    depth0600Ft: num(r.depth_0600_ft),
    footageFt: num(r.footage_ft ?? 0),
    sectionId: (r.section_id as string | null) ?? null,
    mudWeightPpg: numOrNull(r.mud_weight_ppg),
    lossesBbl: numOrNull(r.losses_bbl),
    bitBha: str(r.bit_bha),
    remarks: str(r.remarks),
  };
}

const toPlan = (rows: Row[]) =>
  rows.map((p) => ({ day: num(p.day), plannedDepthFt: num(p.planned_depth_ft) }));

export interface WellListItem {
  well: Well;
  plan: WellData["plan"];
  /** Only date and depth: enough for the list's progress line. */
  reports: DailyReport[];
}

/** Every well with its plan and report depths, for the wells list. */
export async function listWells(): Promise<WellListItem[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("wells")
    .select(
      "id, name, field, rig, status, spud_date, planned_td_ft, plan_points (day, planned_depth_ft), daily_reports (id, well_id, report_date, depth_0600_ft)",
    )
    .order("name");
  if (error) throw new Error(`Could not load wells: ${error.message}`);
  return (data as Row[]).map((r) => ({
    well: toWell(r),
    plan: toPlan(r.plan_points as Row[]),
    reports: withFootage((r.daily_reports as Row[]).map(toReport)),
  }));
}

/** Everything the dashboard needs for one well, or null if it isn't visible. */
export async function loadWell(id: string): Promise<WellData | null> {
  const supabase = await createSupabaseServerClient();
  const { data: well, error } = await supabase
    .from("wells")
    .select(
      "id, name, field, rig, status, spud_date, planned_td_ft, hole_sections (*), plan_points (day, planned_depth_ft), daily_reports (*, report_activities (*))",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) {
    // A malformed id is "not found", not a crash.
    if (error.code === "22P02") return null;
    throw new Error(`Could not load the well: ${error.message}`);
  }
  if (!well) return null;

  const { data: events, error: nptError } = await supabase
    .from("npt_events")
    .select("*")
    .eq("well_id", id);
  if (nptError) throw new Error(`Could not load NPT: ${nptError.message}`);

  const reports = (well.daily_reports as Row[]) ?? [];
  return {
    well: toWell(well),
    sections: (well.hole_sections as Row[])
      .map((s) => ({
        id: str(s.id),
        wellId: str(s.well_id),
        sizeIn: num(s.size_in),
        plannedStartFt: num(s.planned_start_ft),
        plannedEndFt: num(s.planned_end_ft),
        casingSizeIn: numOrNull(s.casing_size_in),
        plannedDays: num(s.planned_days),
      }))
      .sort((a, b) => a.plannedStartFt - b.plannedStartFt),
    plan: toPlan(well.plan_points as Row[]),
    reports: withFootage(reports.map(toReport)),
    activities: reports.flatMap((r) =>
      ((r.report_activities as Row[]) ?? []).map((a) => ({
        id: str(a.id),
        reportId: str(a.report_id),
        fromTime: str(a.from_time).slice(0, 5),
        toTime: str(a.to_time).slice(0, 5),
        hours: num(a.hours),
        code: a.code as ActivityCode,
        description: str(a.description),
      })),
    ),
    nptEvents: (events as Row[]).map((e) => ({
      id: str(e.id),
      wellId: str(e.well_id),
      reportId: (e.report_id as string | null) ?? null,
      startAt: str(e.start_at),
      endAt: str(e.end_at),
      hours: num(e.hours),
      category: e.category as NptCategory,
      vendor: (e.vendor as string | null) ?? null,
      description: str(e.description),
    })),
  };
}
