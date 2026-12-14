import { describe, expect, it } from "vitest";
import { withFootage } from "./calc";
import { demoWell } from "./demoWell";
import { dailySummaries } from "./history";
import type { Activity, DailyReport, NptEvent, Well } from "./types";

const well: Well = { id: "w", name: "W", field: "", rig: "", spudDate: "2027-01-10", plannedTdFt: 8000, status: "drilling" };
const report = (id: string, reportDate: string, depth0600Ft: number, footageFt = 0): DailyReport => ({
  id,
  wellId: "w",
  reportDate,
  depth0600Ft,
  footageFt,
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

describe("withFootage", () => {
  it("works footage out from the depths, ignoring what was stored", () => {
    const out = withFootage([report("b", "2027-01-12", 2100, 999), report("a", "2027-01-11", 1200, 5)]);
    expect(out.map((r) => [r.id, r.footageFt])).toEqual([
      ["a", 1200],
      ["b", 900],
    ]);
  });

  it("follows a corrected depth into the next day", () => {
    const out = withFootage([report("a", "2027-01-11", 1300), report("b", "2027-01-12", 2100)]);
    expect(out[1].footageFt).toBe(800);
  });

  it("matches the demo well's stored footage", () => {
    const { reports } = demoWell();
    expect(withFootage(reports).map((r) => r.footageFt)).toEqual(
      [...reports].sort((a, b) => a.reportDate.localeCompare(b.reportDate)).map((r) => r.footageFt),
    );
  });
});

describe("dailySummaries", () => {
  const reports = [report("a", "2027-01-11", 1200), report("b", "2027-01-12", 2100)];
  const activities = [
    line("a", "drilling", 20),
    line("a", "npt", 4),
    line("b", "drilling", 18),
    line("b", "npt", 3),
  ];
  const events: NptEvent[] = [
    { id: "e1", wellId: "w", reportId: "a", startAt: "", endAt: "", hours: 4, category: "equipment", vendor: null, description: "" },
  ];

  it("gives each day its footage, ROP, NPT and hours check", () => {
    const [a, b] = dailySummaries(well, reports, activities, events);
    expect(a).toMatchObject({ day: 1, footageFt: 1200, drillingHours: 20, ropFtHr: 60, nptHours: 4, loggedHours: 24, hoursOk: true });
    // Day b's NPT line has no event: it still counts.
    expect(b).toMatchObject({ day: 2, footageFt: 900, ropFtHr: 50, nptHours: 3, loggedHours: 21, hoursOk: false, cumulativeNptHours: 7 });
  });

  it("has no ROP on a day without drilling", () => {
    const [a] = dailySummaries(well, [report("a", "2027-01-11", 0)], [line("a", "casing", 24)], []);
    expect(a.ropFtHr).toBeNull();
  });
});
