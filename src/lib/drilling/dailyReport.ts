/**
 * The daily drilling report (DDR) as the engineer fills it in: checks, the
 * prefill from the previous report, and the rows save_daily_report stores.
 *
 * The report day runs 06:00 to 06:00 and is dated by the morning it ends.
 * Times are the rig's local clock, kept as written (no time-zone shifting).
 */
import { addDays, checkReportHours, hoursBetween, sortReports } from "./calc";
import type { ActivityCode, DailyReport, HoleSection, NptCategory, Well } from "./types";

export const REPORT_START = "06:00";

export interface LineInput {
  fromTime: string;
  toTime: string;
  code: ActivityCode;
  description: string;
  /** Only for NPT lines. */
  nptCategory: NptCategory | null;
  vendor: string;
}

export interface ReportInput {
  id: string;
  reportDate: string;
  depth0600Ft: number;
  sectionId: string | null;
  mudWeightPpg: number | null;
  lossesBbl: number | null;
  bitBha: string;
  remarks: string;
  lines: LineInput[];
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const lineHours = (line: Pick<LineInput, "fromTime" | "toTime">) =>
  TIME.test(line.fromTime) && TIME.test(line.toTime) ? hoursBetween(line.fromTime, line.toTime) : 0;

/** The report before this one (by date), or null for the first report. */
export function previousReport(reports: DailyReport[], reportDate: string): DailyReport | null {
  return sortReports(reports).filter((r) => r.reportDate < reportDate).at(-1) ?? null;
}

/** The hole section a depth falls in; past the last section, the last one. */
export function sectionForDepth(sections: HoleSection[], depthFt: number): HoleSection | null {
  const sorted = [...sections].sort((a, b) => a.plannedStartFt - b.plannedStartFt);
  return sorted.find((s) => depthFt < s.plannedEndFt) ?? sorted.at(-1) ?? null;
}

export interface ReportDefaults {
  reportDate: string;
  sectionId: string | null;
  mudWeightPpg: number | null;
  bitBha: string;
}

/**
 * What a new report starts with: the day after the latest report (or the day
 * after spud), and yesterday's section, mud weight and BHA, which rarely change
 * overnight. Depth is left for the engineer: it must be read off the rig.
 */
export function nextReportDefaults(
  well: Well,
  sections: HoleSection[],
  reports: DailyReport[],
): ReportDefaults {
  const last = sortReports(reports).at(-1);
  if (!last) {
    return {
      reportDate: addDays(well.spudDate, 1),
      sectionId: sectionForDepth(sections, 0)?.id ?? null,
      mudWeightPpg: null,
      bitBha: "",
    };
  }
  return {
    reportDate: addDays(last.reportDate, 1),
    sectionId: last.sectionId ?? sectionForDepth(sections, last.depth0600Ft)?.id ?? null,
    mudWeightPpg: last.mudWeightPpg,
    bitBha: last.bitBha,
  };
}

/** Everything wrong with the report, in reading order. Empty means it can be saved. */
export function checkReport(
  input: ReportInput,
  context: { well: Well; reports: DailyReport[] },
): string[] {
  const errors: string[] = [];
  const { well, reports } = context;

  if (input.reportDate <= well.spudDate) {
    errors.push(`The report date must be after spud (${well.spudDate}).`);
  }
  const clash = reports.find((r) => r.reportDate === input.reportDate && r.id !== input.id);
  if (clash) errors.push(`There is already a report for ${input.reportDate}. Open it to edit.`);

  if (!(input.depth0600Ft >= 0)) errors.push("Enter the depth at 06:00.");
  const prev = previousReport(reports, input.reportDate);
  if (prev && input.depth0600Ft < prev.depth0600Ft) {
    errors.push(`Depth ${input.depth0600Ft} ft is shallower than the previous report (${prev.depth0600Ft} ft).`);
  }

  if (input.lines.length === 0) {
    errors.push("Add the day's activities.");
    return errors;
  }
  input.lines.forEach((line, i) => {
    const label = `Line ${i + 1}`;
    if (!TIME.test(line.fromTime) || !TIME.test(line.toTime)) {
      errors.push(`${label}: enter times as HH:MM.`);
      return;
    }
    const expectedFrom = i === 0 ? REPORT_START : input.lines[i - 1].toTime;
    if (line.fromTime !== expectedFrom) {
      errors.push(`${label} starts at ${line.fromTime}; it should start at ${expectedFrom}.`);
    }
    if (line.code === "npt" && !line.nptCategory) errors.push(`${label}: choose what caused the NPT.`);
  });

  const hours = checkReportHours(input.lines.map((l) => ({ hours: lineHours(l) })));
  if (!hours.ok) {
    errors.push(
      hours.missingHours > 0
        ? `The lines cover ${hours.totalHours} h; ${hours.missingHours} h are missing to reach 24 h.`
        : `The lines cover ${hours.totalHours} h, more than 24 h.`,
    );
  }
  return errors;
}

/**
 * A report-clock time as a timestamp. 06:00 to midnight belongs to the day
 * before the report date; after midnight to the report date itself. An end
 * time of 06:00 is the end of the report, so it is on the report date.
 */
export function reportClockToTimestamp(reportDate: string, time: string, isEnd = false): string {
  const afterStart = isEnd ? time > REPORT_START : time >= REPORT_START;
  const date = afterStart ? addDays(reportDate, -1) : reportDate;
  return `${date}T${time}:00`;
}

/** The arguments save_daily_report takes (snake_case, like the tables). */
export function toSavePayload(
  input: ReportInput,
  context: { wellId: string; previousDepthFt: number; clientUpdatedAt: string },
) {
  return {
    report: {
      id: input.id,
      well_id: context.wellId,
      report_date: input.reportDate,
      depth_0600_ft: input.depth0600Ft,
      footage_ft: Math.max(0, input.depth0600Ft - context.previousDepthFt),
      section_id: input.sectionId,
      mud_weight_ppg: input.mudWeightPpg,
      losses_bbl: input.lossesBbl,
      bit_bha: input.bitBha.trim(),
      remarks: input.remarks.trim(),
      client_updated_at: context.clientUpdatedAt,
    },
    activities: input.lines.map((l) => ({
      from_time: l.fromTime,
      to_time: l.toTime,
      hours: lineHours(l),
      code: l.code,
      description: l.description.trim(),
    })),
    npt: input.lines
      .filter((l) => l.code === "npt")
      .map((l) => ({
        start_at: reportClockToTimestamp(input.reportDate, l.fromTime),
        end_at: reportClockToTimestamp(input.reportDate, l.toTime, true),
        hours: lineHours(l),
        category: l.nptCategory,
        vendor: l.vendor.trim(),
        description: l.description.trim(),
      })),
  };
}
