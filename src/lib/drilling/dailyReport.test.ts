import { describe, expect, it } from "vitest";
import {
  checkReport,
  nextReportDefaults,
  reportClockToTimestamp,
  sectionForDepth,
  toSavePayload,
  type LineInput,
  type ReportInput,
} from "./dailyReport";
import type { DailyReport, HoleSection, Well } from "./types";

const well: Well = {
  id: "w1",
  name: "K-12",
  field: "",
  rig: "",
  spudDate: "2027-01-10",
  plannedTdFt: 8000,
  status: "drilling",
};
const sections: HoleSection[] = [
  { id: "s2", wellId: "w1", sizeIn: 8.5, plannedStartFt: 3000, plannedEndFt: 8000, casingSizeIn: null, plannedDays: 9 },
  { id: "s1", wellId: "w1", sizeIn: 12.25, plannedStartFt: 0, plannedEndFt: 3000, casingSizeIn: 9.625, plannedDays: 6 },
];
const yesterday: DailyReport = {
  id: "r1",
  wellId: "w1",
  reportDate: "2027-01-11",
  depth0600Ft: 1200,
  footageFt: 1200,
  sectionId: "s1",
  mudWeightPpg: 9.2,
  lossesBbl: null,
  bitBha: "PDC #1",
  remarks: "",
};

const line = (fromTime: string, toTime: string, over: Partial<LineInput> = {}): LineInput => ({
  fromTime,
  toTime,
  code: "drilling",
  description: "",
  nptCategory: null,
  vendor: "",
  ...over,
});
const input = (over: Partial<ReportInput> = {}): ReportInput => ({
  id: "r2",
  reportDate: "2027-01-12",
  depth0600Ft: 2100,
  sectionId: "s1",
  mudWeightPpg: 9.3,
  lossesBbl: null,
  bitBha: "PDC #1",
  remarks: "",
  lines: [
    line("06:00", "14:00"),
    line("14:00", "16:30", { code: "npt", nptCategory: "equipment", vendor: " Atlas ", description: "top drive" }),
    line("16:30", "06:00"),
  ],
  ...over,
});
const context = { well, reports: [yesterday] };

describe("sectionForDepth", () => {
  it("finds the section a depth is in, and keeps the last one past TD", () => {
    expect(sectionForDepth(sections, 0)?.id).toBe("s1");
    expect(sectionForDepth(sections, 3000)?.id).toBe("s2");
    expect(sectionForDepth(sections, 9000)?.id).toBe("s2");
    expect(sectionForDepth([], 100)).toBeNull();
  });
});

describe("nextReportDefaults", () => {
  it("starts the day after spud with the top section", () => {
    expect(nextReportDefaults(well, sections, [])).toEqual({
      reportDate: "2027-01-11",
      sectionId: "s1",
      mudWeightPpg: null,
      bitBha: "",
    });
  });

  it("carries yesterday's section, mud weight and BHA to the next day", () => {
    expect(nextReportDefaults(well, sections, [yesterday])).toEqual({
      reportDate: "2027-01-12",
      sectionId: "s1",
      mudWeightPpg: 9.2,
      bitBha: "PDC #1",
    });
  });
});

describe("checkReport", () => {
  it("accepts a complete report", () => {
    expect(checkReport(input(), context)).toEqual([]);
  });

  it("needs the lines to run on from 06:00 and total 24 h", () => {
    const errors = checkReport(input({ lines: [line("06:00", "14:00"), line("15:00", "05:00")] }), context);
    expect(errors).toEqual([
      "Line 2 starts at 15:00; it should start at 14:00.",
      "The lines cover 22 h; 2 h are missing to reach 24 h.",
    ]);
  });

  it("needs a cause for NPT and valid times", () => {
    const errors = checkReport(
      input({ lines: [line("06:00", "6pm"), line("06:00", "06:00", { code: "npt" })] }),
      context,
    );
    expect(errors).toContain("Line 1: enter times as HH:MM.");
    expect(errors).toContain("Line 2: choose what caused the NPT.");
  });

  it("refuses a shallower depth, a date on or before spud, and a second report for a day", () => {
    expect(checkReport(input({ depth0600Ft: 1000 }), context).join()).toMatch(/shallower than the previous report/);
    expect(checkReport(input({ reportDate: "2027-01-10" }), context).join()).toMatch(/after spud/);
    expect(checkReport(input({ reportDate: "2027-01-11" }), context).join()).toMatch(/already a report/);
  });

  it("lets a report be edited in place", () => {
    expect(checkReport(input({ id: "r1", reportDate: "2027-01-11", depth0600Ft: 1250 }), context)).toEqual([]);
  });
});

describe("reportClockToTimestamp", () => {
  it("puts 06:00 to midnight on the day before the report date", () => {
    expect(reportClockToTimestamp("2027-01-12", "06:00")).toBe("2027-01-11T06:00:00");
    expect(reportClockToTimestamp("2027-01-12", "23:30")).toBe("2027-01-11T23:30:00");
    expect(reportClockToTimestamp("2027-01-12", "02:00")).toBe("2027-01-12T02:00:00");
  });

  it("treats a 06:00 end as the end of the report", () => {
    expect(reportClockToTimestamp("2027-01-12", "06:00", true)).toBe("2027-01-12T06:00:00");
  });
});

describe("toSavePayload", () => {
  it("computes footage, line hours and one NPT event per NPT line", () => {
    const p = toSavePayload(input(), { wellId: "w1", previousDepthFt: 1200, clientUpdatedAt: "2027-01-12T06:05:00Z" });
    expect(p.report).toMatchObject({ id: "r2", well_id: "w1", footage_ft: 900, client_updated_at: "2027-01-12T06:05:00Z" });
    expect(p.activities.map((a) => a.hours)).toEqual([8, 2.5, 13.5]);
    expect(p.npt).toEqual([
      {
        start_at: "2027-01-11T14:00:00",
        end_at: "2027-01-11T16:30:00",
        hours: 2.5,
        category: "equipment",
        vendor: "Atlas",
        description: "top drive",
      },
    ]);
  });
});
