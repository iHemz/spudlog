/**
 * The well as an Excel workbook, for engineers who still need to send a file
 * or keep their own sheets. Every number comes from the same calculations as
 * the dashboard, so the file and the screen always agree.
 */
import * as XLSX from "xlsx";
import { lookahead, nptSummary, planVsActual, ropBySection } from "@/lib/drilling/calc";
import { dailySummaries } from "@/lib/drilling/history";
import type { WellData } from "@/lib/drilling/types";

const sheet = (rows: (string | number | null)[][], widths: number[]) => {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = widths.map((wch) => ({ wch }));
  return ws;
};

export function wellWorkbook(data: WellData, companyName: string): XLSX.WorkBook {
  const { well, sections, plan, reports, activities, nptEvents } = data;
  const la = lookahead(well, plan, reports);
  const npt = nptSummary(nptEvents, activities, reports.length);
  const days = dailySummaries(well, reports, activities, nptEvents);
  const dateOf = new Map(reports.map((r) => [r.id, r.reportDate]));
  const wb = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    wb,
    sheet(
      [
        ["Company", companyName],
        ["Well", well.name],
        ["Field", well.field],
        ["Rig", well.rig],
        ["Spud date", well.spudDate],
        ["Status", well.status],
        ["Planned TD (ft)", well.plannedTdFt],
        [],
        ["Depth at last report (ft)", la.currentDepthFt],
        ["Day", la.daysElapsed],
        ["Planned days", la.plannedTotalDays],
        ["Days behind plan (negative = ahead)", la.daysBehindPlan],
        ["Planned finish", la.plannedFinishDate],
        ["Projected finish", la.projectedFinishDate],
        ["Projection basis", la.basis === "actual" ? "performance so far" : "plan (too few reports)"],
        ["NPT (h)", npt.totalHours],
        ["NPT share of rig time", npt.nptRate],
      ],
      [36, 28],
    ),
    "Summary",
  );

  XLSX.utils.book_append_sheet(
    wb,
    sheet(
      [
        ["Date", "Day", "Depth 06:00 (ft)", "Footage (ft)", "Drilling (h)", "ROP (ft/h)", "NPT (h)", "Logged (h)", "Mud (ppg)", "Losses (bbl)", "Bit / BHA", "Remarks"],
        ...days.map((d) => [
          d.report.reportDate,
          d.day,
          d.report.depth0600Ft,
          d.footageFt,
          d.drillingHours,
          d.ropFtHr,
          d.nptHours,
          d.loggedHours,
          d.report.mudWeightPpg,
          d.report.lossesBbl,
          d.report.bitBha,
          d.report.remarks,
        ]),
      ],
      [11, 5, 15, 12, 11, 10, 8, 10, 9, 11, 24, 40],
    ),
    "Daily reports",
  );

  XLSX.utils.book_append_sheet(
    wb,
    sheet(
      [
        ["Report date", "From", "To", "Hours", "Code", "Description"],
        ...[...activities]
          .sort((a, b) => (dateOf.get(a.reportId) ?? "").localeCompare(dateOf.get(b.reportId) ?? ""))
          .map((a) => [dateOf.get(a.reportId) ?? "", a.fromTime, a.toTime, a.hours, a.code, a.description]),
      ],
      [11, 7, 7, 7, 12, 50],
    ),
    "Activities",
  );

  XLSX.utils.book_append_sheet(
    wb,
    sheet(
      [
        ["Report date", "Start", "End", "Hours", "Cause", "Vendor", "Description"],
        ...[...nptEvents]
          .sort((a, b) => a.startAt.localeCompare(b.startAt))
          .map((e) => [
            e.reportId ? (dateOf.get(e.reportId) ?? "") : "",
            e.startAt.slice(0, 16).replace("T", " "),
            e.endAt.slice(0, 16).replace("T", " "),
            e.hours,
            e.category,
            e.vendor,
            e.description,
          ]),
      ],
      [11, 17, 17, 7, 12, 22, 40],
    ),
    "NPT",
  );

  const sectionSize = new Map(sections.map((s) => [s.id, s.sizeIn]));
  XLSX.utils.book_append_sheet(
    wb,
    sheet(
      [
        ["Section (in)", "Footage (ft)", "Drilling (h)", "ROP (ft/h)"],
        ...ropBySection(sections, reports, activities).map((row) => [
          sectionSize.get(row.key) ?? null,
          row.footageFt,
          row.drillingHours,
          row.ropFtHr,
        ]),
      ],
      [12, 12, 12, 10],
    ),
    "ROP by section",
  );

  XLSX.utils.book_append_sheet(
    wb,
    sheet(
      [["Day", "Planned depth (ft)", "Actual depth (ft)"], ...planVsActual(well, plan, reports).map((r) => [r.day, r.plannedFt, r.actualFt])],
      [6, 18, 16],
    ),
    "Plan vs actual",
  );

  return wb;
}

/** A safe file name, e.g. "K-12 daily reports 2027-01-20.xlsx". */
export function exportFileName(wellName: string, today: string): string {
  const safe = wellName.replace(/[^\w .-]+/g, "").trim() || "well";
  return `${safe} daily reports ${today}.xlsx`;
}
