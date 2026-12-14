/**
 * One line per daily report for the history page, the printed DDR and the
 * Excel export: the numbers an engineer reads off a DDR, all derived.
 */
import { checkReportHours, dayNumber, withFootage } from "./calc";
import type { Activity, DailyReport, NptEvent, Well } from "./types";

export interface DaySummary {
  report: DailyReport;
  /** Days since spud. */
  day: number;
  footageFt: number;
  drillingHours: number;
  /** Feet per drilling hour; null with no drilling that day. */
  ropFtHr: number | null;
  nptHours: number;
  /** Activity hours logged; a complete report has 24. */
  loggedHours: number;
  hoursOk: boolean;
  /** NPT since spud, up to and including this report. */
  cumulativeNptHours: number;
}

const round = (n: number, dp = 1) => Math.round(n * 10 ** dp) / 10 ** dp;

/**
 * NPT hours for a report: its NPT events, or its NPT-coded lines when no
 * event covers them, whichever is larger, so no NPT hour goes missing.
 */
function nptHoursFor(reportId: string, lines: Activity[], events: NptEvent[]): number {
  const fromEvents = events.filter((e) => e.reportId === reportId).reduce((s, e) => s + e.hours, 0);
  const fromLines = lines.filter((a) => a.code === "npt").reduce((s, a) => s + a.hours, 0);
  return Math.max(fromEvents, fromLines);
}

/** Every report in date order, with its day's numbers. */
export function dailySummaries(
  well: Well,
  reports: DailyReport[],
  activities: Activity[],
  events: NptEvent[],
): DaySummary[] {
  let cumulative = 0;
  return withFootage(reports).map((report) => {
    const lines = activities.filter((a) => a.reportId === report.id);
    const drillingHours = round(lines.filter((a) => a.code === "drilling").reduce((s, a) => s + a.hours, 0), 2);
    const nptHours = round(nptHoursFor(report.id, lines, events), 2);
    const hours = checkReportHours(lines);
    cumulative += nptHours;
    return {
      report,
      day: dayNumber(well.spudDate, report.reportDate),
      footageFt: report.footageFt,
      drillingHours,
      ropFtHr: drillingHours > 0 ? round(report.footageFt / drillingHours) : null,
      nptHours,
      loggedHours: hours.totalHours,
      hoursOk: hours.ok,
      cumulativeNptHours: round(cumulative, 2),
    };
  });
}
