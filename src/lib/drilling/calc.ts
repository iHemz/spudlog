/**
 * Drilling calculations. Pure functions over the stored rows: nothing here is
 * persisted, so the numbers on the dashboard can never drift from the DDRs.
 */
import type {
  Activity,
  DailyReport,
  HoleSection,
  NptEvent,
  PlanPoint,
  Well,
} from "./types";

const MS_PER_DAY = 86_400_000;
/** Tolerance for the 24-hour check, so 23.99 from rounding still passes. */
const HOURS_TOLERANCE = 0.01;
/** Fewer reports than this and the lookahead falls back to the plan. */
export const MIN_REPORTS_FOR_LOOKAHEAD = 3;

const round = (n: number, dp = 1) => Math.round(n * 10 ** dp) / 10 ** dp;

function toUtcMs(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(isoDate: string, days: number): string {
  return new Date(toUtcMs(isoDate) + Math.round(days * MS_PER_DAY))
    .toISOString()
    .slice(0, 10);
}

/** Days since spud for a report date: the report dated the day after spud is day 1. */
export function dayNumber(spudDate: string, reportDate: string): number {
  return Math.round((toUtcMs(reportDate) - toUtcMs(spudDate)) / MS_PER_DAY);
}

export function sortReports(reports: DailyReport[]): DailyReport[] {
  return [...reports].sort((a, b) => a.reportDate.localeCompare(b.reportDate));
}

/**
 * Reports in date order with footage worked out from the depths: each day's
 * 06:00 depth less the day before's (the first day from 0 ft). Footage is
 * derived, never trusted from storage (ADR-004), so correcting an old depth
 * fixes the next day's footage too.
 */
export function withFootage(reports: DailyReport[]): DailyReport[] {
  let previousDepth = 0;
  return sortReports(reports).map((r) => {
    const footageFt = Math.max(0, round(r.depth0600Ft - previousDepth));
    previousDepth = r.depth0600Ft;
    return { ...r, footageFt };
  });
}

/* ------------------------------------------------------------------ */
/* Daily report checks                                                 */
/* ------------------------------------------------------------------ */

export interface HoursCheck {
  totalHours: number;
  ok: boolean;
  /** Positive when hours are missing, negative when over 24. */
  missingHours: number;
}

/** Activity lines on a DDR must total 24 hours. */
export function checkReportHours(activities: Pick<Activity, "hours">[]): HoursCheck {
  const totalHours = round(
    activities.reduce((sum, a) => sum + a.hours, 0),
    2,
  );
  const missingHours = round(24 - totalHours, 2);
  return { totalHours, ok: Math.abs(missingHours) <= HOURS_TOLERANCE, missingHours };
}

/** Hours between two "HH:MM" times on the report clock; wraps past midnight. */
export function hoursBetween(from: string, to: string): number {
  const mins = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  };
  let diff = mins(to) - mins(from);
  if (diff <= 0) diff += 24 * 60;
  return round(diff / 60, 2);
}

/* ------------------------------------------------------------------ */
/* Planned vs actual                                                   */
/* ------------------------------------------------------------------ */

export interface CurvePoint {
  day: number;
  depthFt: number;
}

/** Planned depth on any (fractional) day, by linear interpolation. */
export function plannedDepthOnDay(plan: PlanPoint[], day: number): number {
  const pts = withOrigin(plan);
  if (day <= pts[0].day) return pts[0].plannedDepthFt;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (day <= b.day) {
      const t = (day - a.day) / (b.day - a.day);
      return a.plannedDepthFt + t * (b.plannedDepthFt - a.plannedDepthFt);
    }
  }
  return pts[pts.length - 1].plannedDepthFt;
}

/**
 * The earliest (fractional) day on which the plan reaches a depth. Earliest,
 * so time spent on flat-time work (casing, cementing) at that depth counts as
 * behind plan until the plan starts drilling again: the conservative reading.
 */
export function plannedDayForDepth(plan: PlanPoint[], depthFt: number): number {
  const pts = withOrigin(plan);
  if (depthFt <= pts[0].plannedDepthFt) return pts[0].day;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (depthFt <= b.plannedDepthFt) {
      const t = (depthFt - a.plannedDepthFt) / (b.plannedDepthFt - a.plannedDepthFt);
      return a.day + t * (b.day - a.day);
    }
  }
  return pts[pts.length - 1].day;
}

function withOrigin(plan: PlanPoint[]): PlanPoint[] {
  const sorted = [...plan].sort((a, b) => a.day - b.day);
  if (sorted.length === 0 || sorted[0].day > 0) {
    sorted.unshift({ day: 0, plannedDepthFt: 0 });
  }
  return sorted;
}

/** Actual days-vs-depth curve from the DDRs, starting at spud (day 0, 0 ft). */
export function actualCurve(well: Well, reports: DailyReport[]): CurvePoint[] {
  return [
    { day: 0, depthFt: 0 },
    ...sortReports(reports).map((r) => ({
      day: dayNumber(well.spudDate, r.reportDate),
      depthFt: r.depth0600Ft,
    })),
  ];
}

export interface PlanVsActualRow {
  day: number;
  plannedFt: number | null;
  actualFt: number | null;
}

/** Plan and actual merged by day: the chart's data, and its table fallback. */
export function planVsActual(
  well: Well,
  plan: PlanPoint[],
  reports: DailyReport[],
): PlanVsActualRow[] {
  const rows = new Map<number, PlanVsActualRow>();
  const row = (day: number) => {
    if (!rows.has(day)) rows.set(day, { day, plannedFt: null, actualFt: null });
    return rows.get(day)!;
  };
  for (const p of withOrigin(plan)) row(p.day).plannedFt = p.plannedDepthFt;
  for (const a of actualCurve(well, reports)) row(a.day).actualFt = a.depthFt;
  return [...rows.values()].sort((a, b) => a.day - b.day);
}

/* ------------------------------------------------------------------ */
/* ROP                                                                 */
/* ------------------------------------------------------------------ */

export interface RopRow {
  key: string;
  footageFt: number;
  drillingHours: number;
  /** Feet per hour on bottom; null when no drilling hours were logged. */
  ropFtHr: number | null;
}

function drillingHoursByReport(activities: Activity[]): Map<string, number> {
  const hours = new Map<string, number>();
  for (const a of activities) {
    if (a.code !== "drilling") continue;
    hours.set(a.reportId, (hours.get(a.reportId) ?? 0) + a.hours);
  }
  return hours;
}

function ropRow(key: string, footageFt: number, drillingHours: number): RopRow {
  return {
    key,
    footageFt,
    drillingHours: round(drillingHours, 2),
    ropFtHr: drillingHours > 0 ? round(footageFt / drillingHours) : null,
  };
}

/** ROP for each report day: footage over hours coded as drilling. */
export function ropByDay(reports: DailyReport[], activities: Activity[]): RopRow[] {
  const hours = drillingHoursByReport(activities);
  return sortReports(reports).map((r) =>
    ropRow(r.reportDate, r.footageFt, hours.get(r.id) ?? 0),
  );
}

/** ROP for each hole section, in section order; key is the section id. */
export function ropBySection(
  sections: HoleSection[],
  reports: DailyReport[],
  activities: Activity[],
): RopRow[] {
  const hours = drillingHoursByReport(activities);
  return [...sections]
    .sort((a, b) => a.plannedStartFt - b.plannedStartFt)
    .map((s) => {
      const inSection = reports.filter((r) => r.sectionId === s.id);
      return ropRow(
        s.id,
        inSection.reduce((sum, r) => sum + r.footageFt, 0),
        inSection.reduce((sum, r) => sum + (hours.get(r.id) ?? 0), 0),
      );
    });
}

/* ------------------------------------------------------------------ */
/* NPT                                                                 */
/* ------------------------------------------------------------------ */

export const UNASSIGNED_VENDOR = "Unassigned";
export const UNCLASSIFIED = "unclassified";

export interface NptBreakdownRow {
  key: string;
  hours: number;
  /** Share of all NPT hours, 0..1. */
  share: number;
}

export interface NptSummary {
  totalHours: number;
  /** NPT as a share of all elapsed rig time, 0..1. */
  nptRate: number;
  byVendor: NptBreakdownRow[];
  byCategory: NptBreakdownRow[];
}

/**
 * NPT totals. Hours come from NPT events; DDR lines coded "npt" that no event
 * covers (the fallback when the NPT form failed) count as unclassified until
 * someone logs the event, so no NPT hour is lost or counted twice.
 */
export function nptSummary(
  events: NptEvent[],
  activities: Activity[],
  reportCount: number,
): NptSummary {
  const byVendor = new Map<string, number>();
  const byCategory = new Map<string, number>();
  const add = (m: Map<string, number>, k: string, h: number) =>
    m.set(k, (m.get(k) ?? 0) + h);

  for (const e of events) {
    add(byVendor, e.vendor?.trim() || UNASSIGNED_VENDOR, e.hours);
    add(byCategory, e.category, e.hours);
  }

  const eventHoursByReport = new Map<string, number>();
  for (const e of events) {
    if (e.reportId) add(eventHoursByReport, e.reportId, e.hours);
  }
  const lineHoursByReport = new Map<string, number>();
  for (const a of activities) {
    if (a.code === "npt") add(lineHoursByReport, a.reportId, a.hours);
  }
  for (const [reportId, lineHours] of lineHoursByReport) {
    const uncovered = lineHours - (eventHoursByReport.get(reportId) ?? 0);
    if (uncovered > HOURS_TOLERANCE) {
      add(byVendor, UNASSIGNED_VENDOR, uncovered);
      add(byCategory, UNCLASSIFIED, uncovered);
    }
  }

  const totalHours = [...byCategory.values()].reduce((s, h) => s + h, 0);
  const toRows = (m: Map<string, number>): NptBreakdownRow[] =>
    [...m.entries()]
      .map(([key, hours]) => ({
        key,
        hours: round(hours),
        share: totalHours > 0 ? round(hours / totalHours, 3) : 0,
      }))
      .sort((a, b) => b.hours - a.hours);

  const elapsedHours = reportCount * 24;
  return {
    totalHours: round(totalHours),
    nptRate: elapsedHours > 0 ? round(totalHours / elapsedHours, 3) : 0,
    byVendor: toRows(byVendor),
    byCategory: toRows(byCategory),
  };
}

/* ------------------------------------------------------------------ */
/* Lookahead                                                           */
/* ------------------------------------------------------------------ */

export interface Lookahead {
  /** "actual" when projected from performance so far; "plan" is the fallback. */
  basis: "actual" | "plan";
  currentDepthFt: number;
  daysElapsed: number;
  plannedTotalDays: number;
  projectedTotalDays: number;
  projectedFinishDate: string;
  plannedFinishDate: string;
  /** Positive = behind plan, in days, at the current depth. */
  daysBehindPlan: number;
  /** Actual time over planned time to reach the current depth (1 = on plan). */
  performanceFactor: number;
}

/**
 * Projects the finish date by scaling the rest of the plan by how the well has
 * performed so far: actual days to reach the current depth over planned days
 * to reach it. Scaling the plan (not extrapolating ft/day) keeps the flat time
 * the plan already holds for casing, cementing and logging.
 */
export function lookahead(
  well: Well,
  plan: PlanPoint[],
  reports: DailyReport[],
): Lookahead {
  const sorted = sortReports(reports);
  const last = sorted.at(-1);
  const plannedTotalDays = Math.max(0, ...plan.map((p) => p.day));
  const plannedFinishDate = addDays(well.spudDate, plannedTotalDays);
  const currentDepthFt = last?.depth0600Ft ?? 0;
  const daysElapsed = last ? dayNumber(well.spudDate, last.reportDate) : 0;
  const plannedDayAtDepth = plannedDayForDepth(plan, currentDepthFt);

  const fallback: Lookahead = {
    basis: "plan",
    currentDepthFt,
    daysElapsed,
    plannedTotalDays,
    projectedTotalDays: plannedTotalDays,
    projectedFinishDate: plannedFinishDate,
    plannedFinishDate,
    daysBehindPlan: round(daysElapsed - plannedDayAtDepth),
    performanceFactor: 1,
  };

  if (sorted.length < MIN_REPORTS_FOR_LOOKAHEAD || plannedDayAtDepth <= 0) {
    return fallback;
  }

  const performanceFactor = daysElapsed / plannedDayAtDepth;
  const remainingPlannedDays = Math.max(0, plannedTotalDays - plannedDayAtDepth);
  const projectedTotalDays = round(daysElapsed + remainingPlannedDays * performanceFactor);

  return {
    ...fallback,
    basis: "actual",
    projectedTotalDays,
    projectedFinishDate: addDays(well.spudDate, projectedTotalDays),
    performanceFactor: round(performanceFactor, 3),
  };
}

/* ------------------------------------------------------------------ */
/* Well summary (wells list)                                           */
/* ------------------------------------------------------------------ */

export interface WellSummary {
  currentDepthFt: number;
  day: number;
  plannedTotalDays: number;
  nptHours: number;
}

export function wellSummary(
  well: Well,
  plan: PlanPoint[],
  reports: DailyReport[],
  events: NptEvent[],
  activities: Activity[],
): WellSummary {
  const la = lookahead(well, plan, reports);
  return {
    currentDepthFt: la.currentDepthFt,
    day: la.daysElapsed,
    plannedTotalDays: la.plannedTotalDays,
    nptHours: nptSummary(events, activities, reports.length).totalHours,
  };
}

