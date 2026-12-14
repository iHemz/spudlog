import { describe, expect, it } from "vitest";
import {
  addDays,
  checkReportHours,
  dayNumber,
  hoursBetween,
  lookahead,
  nptSummary,
  planVsActual,
  plannedDayForDepth,
  plannedDepthOnDay,
  ropByDay,
  ropBySection,
  UNASSIGNED_VENDOR,
  UNCLASSIFIED,
} from "./calc";
import { demoWell } from "./demoWell";
import type { Activity, DailyReport, NptEvent, PlanPoint, Well } from "./types";

const well: Well = {
  id: "w1",
  name: "Test-1",
  field: "",
  rig: "",
  spudDate: "2026-01-01",
  plannedTdFt: 3000,
  status: "drilling",
};

const plan: PlanPoint[] = [
  { day: 1, plannedDepthFt: 1000 },
  { day: 2, plannedDepthFt: 1000 }, // flat time: casing
  { day: 4, plannedDepthFt: 3000 },
];

const report = (date: string, depth: number, footage: number, id = date): DailyReport => ({
  id,
  wellId: "w1",
  reportDate: date,
  depth0600Ft: depth,
  footageFt: footage,
  sectionId: null,
  mudWeightPpg: null,
  lossesBbl: null,
  bitBha: "",
  remarks: "",
});

const line = (reportId: string, code: Activity["code"], hours: number): Activity => ({
  id: `${reportId}-${code}-${hours}`,
  reportId,
  fromTime: "06:00",
  toTime: "06:00",
  hours,
  code,
  description: "",
});

describe("dates", () => {
  it("counts the report dated the day after spud as day 1", () => {
    expect(dayNumber("2026-01-01", "2026-01-02")).toBe(1);
    expect(dayNumber("2026-12-30", "2027-01-02")).toBe(3);
  });

  it("adds fractional days and keeps the calendar date", () => {
    expect(addDays("2026-02-27", 2)).toBe("2026-03-01");
    expect(addDays("2026-01-01", 2.4)).toBe("2026-01-03");
  });
});

describe("checkReportHours", () => {
  it("passes a day that totals 24 hours", () => {
    expect(checkReportHours([{ hours: 18 }, { hours: 6 }])).toEqual({
      totalHours: 24,
      ok: true,
      missingHours: 0,
    });
  });

  it("reports missing and excess hours", () => {
    expect(checkReportHours([{ hours: 20 }]).missingHours).toBe(4);
    expect(checkReportHours([{ hours: 20 }, { hours: 5 }])).toMatchObject({
      ok: false,
      missingHours: -1,
    });
  });

  it("tolerates rounding from minute-based times", () => {
    // Hours are stored to 2 dp, so three 8-hour-20-minute lines sum to 23.99.
    expect(checkReportHours([{ hours: 8.33 }, { hours: 8.33 }, { hours: 7.33 }]).ok).toBe(true);
    expect(checkReportHours([{ hours: 8 }, { hours: 8 }, { hours: 7.9 }]).ok).toBe(false);
  });
});

describe("hoursBetween", () => {
  it("handles same-day and past-midnight spans", () => {
    expect(hoursBetween("06:00", "14:30")).toBe(8.5);
    expect(hoursBetween("22:00", "02:00")).toBe(4);
    expect(hoursBetween("06:00", "06:00")).toBe(24);
  });
});

describe("plan interpolation", () => {
  it("interpolates planned depth between plan points, from 0 ft on day 0", () => {
    expect(plannedDepthOnDay(plan, 0.5)).toBe(500);
    expect(plannedDepthOnDay(plan, 1.5)).toBe(1000);
    expect(plannedDepthOnDay(plan, 3)).toBe(2000);
    expect(plannedDepthOnDay(plan, 10)).toBe(3000);
  });

  it("finds the earliest day the plan reaches a depth", () => {
    expect(plannedDayForDepth(plan, 1000)).toBe(1); // not day 2: flat time counts as behind
    expect(plannedDayForDepth(plan, 2000)).toBe(3);
    expect(plannedDayForDepth(plan, 9999)).toBe(4);
  });

  it("merges plan and actual by day for the chart and its table", () => {
    const rows = planVsActual(well, plan, [report("2026-01-02", 800, 800)]);
    expect(rows).toEqual([
      { day: 0, plannedFt: 0, actualFt: 0 },
      { day: 1, plannedFt: 1000, actualFt: 800 },
      { day: 2, plannedFt: 1000, actualFt: null },
      { day: 4, plannedFt: 3000, actualFt: null },
    ]);
  });
});

describe("ROP", () => {
  it("divides footage by drilling hours only", () => {
    const r = report("2026-01-02", 500, 500, "r1");
    const rows = ropByDay([r], [line("r1", "drilling", 20), line("r1", "tripping", 4)]);
    expect(rows[0]).toEqual({ key: "2026-01-02", footageFt: 500, drillingHours: 20, ropFtHr: 25 });
  });

  it("gives null ROP on a day with no drilling", () => {
    const r = report("2026-01-02", 500, 0, "r1");
    expect(ropByDay([r], [line("r1", "casing", 24)])[0].ropFtHr).toBeNull();
  });
});

describe("nptSummary", () => {
  const event = (reportId: string, hours: number, vendor: string | null): NptEvent => ({
    id: `${reportId}-e`,
    wellId: "w1",
    reportId,
    startAt: "",
    endAt: "",
    hours,
    category: "equipment",
    vendor,
    description: "",
  });

  it("totals NPT by vendor and category, largest first", () => {
    const s = nptSummary([event("r1", 2, "A"), event("r2", 6, "B")], [], 2);
    expect(s.totalHours).toBe(8);
    expect(s.nptRate).toBeCloseTo(8 / 48, 3);
    expect(s.byVendor.map((v) => v.key)).toEqual(["B", "A"]);
    expect(s.byVendor[0].share).toBe(0.75);
  });

  it("counts NPT lines with no event as unclassified, without double counting", () => {
    const s = nptSummary(
      [event("r1", 3, null)],
      [line("r1", "npt", 3), line("r2", "npt", 2)],
      2,
    );
    expect(s.totalHours).toBe(5);
    expect(s.byVendor).toEqual([{ key: UNASSIGNED_VENDOR, hours: 5, share: 1 }]);
    expect(s.byCategory.find((c) => c.key === UNCLASSIFIED)?.hours).toBe(2);
  });
});

describe("lookahead", () => {
  it("falls back to the plan with fewer than three reports", () => {
    const la = lookahead(well, plan, [report("2026-01-02", 800, 800)]);
    expect(la.basis).toBe("plan");
    expect(la.projectedFinishDate).toBe("2026-01-05");
  });

  it("scales the remaining plan by performance so far", () => {
    // Day 3 at 1,000 ft: the plan got there on day 1, so 3x slower.
    const reports = [
      report("2026-01-02", 400, 400),
      report("2026-01-03", 700, 300),
      report("2026-01-04", 1000, 300),
    ];
    const la = lookahead(well, plan, reports);
    expect(la.basis).toBe("actual");
    expect(la.performanceFactor).toBe(3);
    expect(la.daysBehindPlan).toBe(2);
    expect(la.projectedTotalDays).toBe(3 + (4 - 1) * 3);
  });
});

describe("demo well", () => {
  const d = demoWell();

  it("has 24-hour days and consistent footage", () => {
    for (const r of d.reports) {
      const lines = d.activities.filter((a) => a.reportId === r.id);
      expect(checkReportHours(lines).ok, r.reportDate).toBe(true);
    }
    const footage = d.reports.reduce((s, r) => s + r.footageFt, 0);
    expect(footage).toBe(d.reports.at(-1)!.depth0600Ft);
  });

  it("tells the pitch story: behind plan, NPT led by the rig contractor", () => {
    const la = lookahead(d.well, d.plan, d.reports);
    expect(la).toMatchObject({
      basis: "actual",
      currentDepthFt: 6100,
      daysElapsed: 14,
      plannedTotalDays: 25,
      daysBehindPlan: 1.6,
      projectedTotalDays: 28.3,
      plannedFinishDate: "2026-12-25",
      projectedFinishDate: "2026-12-28",
    });

    const npt = nptSummary(d.nptEvents, d.activities, d.reports.length);
    expect(npt.totalHours).toBe(20.5);
    expect(npt.byVendor.map((v) => [v.key, v.hours])).toEqual([
      ["Atlas Rig Services", 10],
      ["Coral Mud Systems", 5],
      ["Benfield Cementing", 3],
      [UNASSIGNED_VENDOR, 2.5],
    ]);

    const rop = ropBySection(d.sections, d.reports, d.activities).map((r) => r.ropFtHr);
    expect(rop).toEqual([34.3, 37.6, 32.4, null]);
  });

  it("returns a fresh copy each call", () => {
    const a = demoWell();
    a.reports.pop();
    expect(demoWell().reports).toHaveLength(14);
  });
});
