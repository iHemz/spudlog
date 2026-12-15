import { describe, expect, it } from "vitest";
import { companyUsage, type UsageReport } from "./pilotStats";

const report = (reportDate: string, extra: Partial<UsageReport> = {}): UsageReport => ({
  wellId: "w1",
  reportDate,
  createdBy: "eng",
  clientUpdatedAt: `${reportDate}T06:30:00Z`,
  syncedAt: `${reportDate}T06:30:02Z`,
  activityHours: 24,
  hasNpt: false,
  ...extra,
});

describe("companyUsage", () => {
  it("counts filed days against the days since the first report, and finds gaps", () => {
    const u = companyUsage(
      [report("2026-12-01"), report("2026-12-02"), report("2026-12-05"), report("2026-12-06")],
      "2026-12-08",
    );
    expect(u.wells[0]).toMatchObject({
      daysExpected: 8,
      daysFiled: 4,
      daysSinceLast: 2,
      gaps: [
        { from: "2026-12-03", to: "2026-12-04", days: 2 },
        { from: "2026-12-07", to: "2026-12-08", days: 2 },
      ],
    });
  });

  it("has no gaps and no lag when every day up to today is filed", () => {
    const u = companyUsage([report("2026-12-07"), report("2026-12-08")], "2026-12-08");
    expect(u.wells[0]).toMatchObject({ daysExpected: 2, daysFiled: 2, gaps: [], daysSinceLast: 0 });
  });

  it("counts a duplicate date once, and a report dated after today", () => {
    const u = companyUsage([report("2026-12-08"), report("2026-12-08"), report("2026-12-09")], "2026-12-08");
    expect(u.wells[0]).toMatchObject({ daysExpected: 2, daysFiled: 2, daysSinceLast: 0 });
  });

  it("splits by well and by user, and counts offline, complete and NPT reports", () => {
    const u = companyUsage(
      [
        report("2026-12-01", { syncedAt: "2026-12-01T09:00:00Z", hasNpt: true }),
        report("2026-12-02", { activityHours: 18, createdBy: "office" }),
        report("2026-12-01", { wellId: "w2", createdBy: null }),
      ],
      "2026-12-02",
    );
    expect(u.reports).toBe(3);
    expect(u.wells.map((w) => w.wellId)).toEqual(["w1", "w2"]);
    expect([...u.byUser]).toEqual([["eng", 1], ["office", 1], [null, 1]]);
    expect(u).toMatchObject({ heldOffline: 1, complete24h: 2, withNpt: 1 });
  });

  it("is empty with no reports", () => {
    expect(companyUsage([], "2026-12-08")).toMatchObject({ reports: 0, wells: [], heldOffline: 0 });
  });
});
