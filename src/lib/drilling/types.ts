/**
 * Domain types for the drilling tracker. They mirror the Postgres tables in
 * supabase/migrations, in camelCase. Depths are feet, times are hours.
 */

export const ACTIVITY_CODES = [
  "drilling",
  "tripping",
  "casing",
  "cementing",
  "circulating",
  "npt",
  "other",
] as const;
export type ActivityCode = (typeof ACTIVITY_CODES)[number];

export const NPT_CATEGORIES = [
  "equipment",
  "waiting",
  "downhole",
  "weather",
  "logistics",
  "other",
] as const;
export type NptCategory = (typeof NPT_CATEGORIES)[number];

export type WellStatus = "planned" | "drilling" | "completed" | "suspended";

export interface Well {
  id: string;
  name: string;
  field: string;
  rig: string;
  /** ISO date (YYYY-MM-DD) the well was spudded. Day 0 of the well. */
  spudDate: string;
  plannedTdFt: number;
  status: WellStatus;
}

export interface HoleSection {
  id: string;
  wellId: string;
  /** Bit size in inches, e.g. 12.25 for 12-1/4". */
  sizeIn: number;
  plannedStartFt: number;
  plannedEndFt: number;
  casingSizeIn: number | null;
  plannedDays: number;
}

/** One point of the planned days-vs-depth curve. */
export interface PlanPoint {
  day: number;
  plannedDepthFt: number;
}

export interface Activity {
  id: string;
  reportId: string;
  /** "HH:MM" on the 24-hour report clock, starting 06:00. */
  fromTime: string;
  toTime: string;
  hours: number;
  code: ActivityCode;
  description: string;
}

export interface DailyReport {
  id: string;
  wellId: string;
  /** ISO date. The report covers 06:00 the day before to 06:00 on this date. */
  reportDate: string;
  depth0600Ft: number;
  footageFt: number;
  sectionId: string | null;
  mudWeightPpg: number | null;
  lossesBbl: number | null;
  bitBha: string;
  remarks: string;
}

export interface NptEvent {
  id: string;
  wellId: string;
  reportId: string | null;
  startAt: string;
  endAt: string;
  hours: number;
  category: NptCategory;
  /** Null when the NPT is not attributable to a vendor (e.g. weather). */
  vendor: string | null;
  description: string;
}

/** Everything the dashboard needs for one well. */
export interface WellData {
  well: Well;
  sections: HoleSection[];
  plan: PlanPoint[];
  reports: DailyReport[];
  activities: Activity[];
  nptEvents: NptEvent[];
}
