/**
 * Demo-7's 9-5/8" intermediate casing tally, over demoItems(): float shoe,
 * a two-joint shoe track, float collar, then joints to surface, 19 ft short
 * of the rotary (day 4's space-out fills it). One joint is measured short (a
 * typo the check catches) and one has no item yet.
 */
import { demoItems } from "./demoItems";
import type { Tally, TallyLineInput } from "./tally";

export const DEMO_TALLY_ID = "00000000-0000-4000-c000-000000000001";
const lineId = (n: number) =>
  `00000000-0000-4000-c100-${String(n).padStart(12, "0")}`;

export function demoTally(): Tally {
  const [, , intermediate, , , , shoe, collar] = demoItems().map((i) => i.id);
  let n = 1;
  const line = (over: Partial<TallyLineInput>): TallyLineInput => ({
    id: lineId(n++),
    itemId: intermediate,
    jointNo: "",
    lengthFt: 0,
    kind: "joint",
    note: "",
    ...over,
  });
  // Rack measurements: 40.0 to 42.9 ft, deterministic.
  const measured = (j: number) =>
    Math.round((40 + ((j * 37) % 30) / 10) * 100) / 100;
  const joints = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, k) => {
      const j = from + k;
      if (j === 57)
        return line({ jointNo: String(j), lengthFt: 4.15, note: "Re-measure" });
      if (j === 88)
        return line({
          jointNo: String(j),
          lengthFt: measured(j),
          itemId: null,
        });
      return line({ jointNo: String(j), lengthFt: measured(j) });
    });
  return {
    id: DEMO_TALLY_ID,
    wellId: "00000000-0000-4000-8000-000000000001",
    // The 12-1/4" hole section of demoWell().
    sectionId: "00000000-0000-4000-8000-000000000102",
    stringName: '9-5/8" intermediate casing',
    targetShoeFt: 5000,
    targetHangerFt: 0,
    rkbElevationFt: 85,
    status: "draft",
    runOn: null,
    clientUpdatedAt: "2026-12-14T08:00:00.000Z",
    lines: [
      line({ kind: "shoe", itemId: shoe, lengthFt: 1.65 }),
      ...joints(1, 2),
      line({ kind: "collar", itemId: collar, lengthFt: 1.42 }),
      ...joints(3, 121),
    ],
  };
}
