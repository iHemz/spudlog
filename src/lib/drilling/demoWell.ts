/**
 * The demo well: a fictional land well (9,500 ft, four sections, 25 planned
 * days, 14 days of reports with some NPT). It powers the public /demo page,
 * which needs no login or database, and the database seed script, so the
 * pitch and the seeded app tell the same story. Vendor names are invented.
 */
import { addDays, hoursBetween } from "./calc";
import type {
  Activity,
  ActivityCode,
  DailyReport,
  HoleSection,
  NptCategory,
  NptEvent,
  PlanPoint,
  Well,
  WellData,
} from "./types";

/** Deterministic UUIDs, so the seed is idempotent and links stay stable. */
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const WELL_ID = uuid(1);

const well: Well = {
  id: WELL_ID,
  name: "Demo-7",
  field: "Ubeta (demo)",
  rig: "Rig 12 (demo)",
  spudDate: "2026-11-30",
  plannedTdFt: 9500,
  status: "drilling",
};

const sectionId = (n: number) => uuid(100 + n);

const sections: HoleSection[] = [
  { sizeIn: 17.5, start: 0, end: 1200, casing: 13.375, days: 4 },
  { sizeIn: 12.25, start: 1200, end: 5000, casing: 9.625, days: 7 },
  { sizeIn: 8.5, start: 5000, end: 8500, casing: 7, days: 8 },
  { sizeIn: 6, start: 8500, end: 9500, casing: 4.5, days: 6 },
].map((s, i) => ({
  id: sectionId(i + 1),
  wellId: WELL_ID,
  sizeIn: s.sizeIn,
  plannedStartFt: s.start,
  plannedEndFt: s.end,
  casingSizeIn: s.casing,
  plannedDays: s.days,
}));

// Planned depth at the end of each day, day 1..25.
const plannedDepths = [
  700, 1200, 1200, 1200, 2100, 3000, 3900, 4600, 5000, 5000, 5000, 5800, 6600,
  7300, 7900, 8500, 8500, 8500, 8500, 8900, 9300, 9500, 9500, 9500, 9500,
];
const plan: PlanPoint[] = plannedDepths.map((depth, i) => ({
  day: i + 1,
  plannedDepthFt: depth,
}));

type Line = [ActivityCode, number, string];
interface DaySpec {
  depth: number;
  section: number;
  mud: number;
  losses: number;
  bha: string;
  remarks: string;
  lines: Line[];
  npt?: { category: NptCategory; vendor: string | null; description: string };
}

const BHA1 = '17-1/2" milled tooth bit, mud motor';
const BHA2 = '12-1/4" PDC bit, mud motor, MWD';
const BHA3 = '8-1/2" PDC bit, RSS, MWD';

// Day 1 is the report dated the day after spud. Every day's lines total 24 h.
const days: DaySpec[] = [
  { depth: 600, section: 1, mud: 9.0, losses: 0, bha: BHA1, remarks: "Spudded, drilled surface hole.", lines: [["drilling", 18, "Drill 17-1/2\" hole 0-600 ft"], ["circulating", 2, "Circulate hole clean"], ["other", 4, "Rig service, pre-spud checks"]] },
  { depth: 1200, section: 1, mud: 9.2, losses: 0, bha: BHA1, remarks: "Section TD at 1,200 ft.", lines: [["drilling", 17, "Drill 17-1/2\" hole 600-1,200 ft"], ["circulating", 3, "Circulate bottoms up x2"], ["tripping", 4, "POOH to run casing"]] },
  { depth: 1200, section: 1, mud: 9.2, losses: 0, bha: BHA1, remarks: "Ran 13-3/8\" casing.", lines: [["casing", 16, "Run 13-3/8\" casing to 1,195 ft"], ["cementing", 6, "Cement 13-3/8\" casing"], ["other", 2, "WOC"]] },
  { depth: 1200, section: 1, mud: 9.2, losses: 0, bha: BHA1, remarks: "BOP test failed on first attempt; annular seal replaced.", lines: [["other", 14, "Nipple up BOP"], ["npt", 4, "BOP test failed, replace annular seal"], ["other", 6, "Retest BOP, pick up 12-1/4\" BHA"]], npt: { category: "equipment", vendor: "Atlas Rig Services", description: "Annular preventer failed pressure test; seal replaced." } },
  { depth: 1900, section: 2, mud: 9.6, losses: 0, bha: BHA2, remarks: "Drilled out shoe, FIT 13.5 ppg EMW.", lines: [["tripping", 3, "RIH to float collar"], ["drilling", 3, "Drill out shoe track, 10 ft new hole, FIT"], ["drilling", 16, "Drill 12-1/4\" hole to 1,900 ft"], ["circulating", 2, "Circulate"]] },
  { depth: 2800, section: 2, mud: 9.8, losses: 0, bha: BHA2, remarks: "Good progress.", lines: [["drilling", 21, "Drill 12-1/4\" hole 1,900-2,800 ft"], ["circulating", 2, "Circulate"], ["other", 1, "Rig service"]] },
  { depth: 3500, section: 2, mud: 10.0, losses: 0, bha: BHA2, remarks: "Top drive fault cost 6 h.", lines: [["drilling", 16, "Drill 12-1/4\" hole 2,800-3,500 ft"], ["npt", 6, "Top drive failure, repair"], ["circulating", 2, "Circulate while repairing"]], npt: { category: "equipment", vendor: "Atlas Rig Services", description: "Top drive lost rotation; replaced a faulty VFD card." } },
  { depth: 4300, section: 2, mud: 10.2, losses: 0, bha: BHA2, remarks: "", lines: [["drilling", 20, "Drill 12-1/4\" hole 3,500-4,300 ft"], ["circulating", 3, "Circulate, check flow"], ["other", 1, "Rig service"]] },
  { depth: 4750, section: 2, mud: 10.4, losses: 0, bha: BHA2, remarks: "Waited on mud chemicals from base.", lines: [["drilling", 15, "Drill 12-1/4\" hole 4,300-4,750 ft"], ["npt", 5, "Wait on barite delivery"], ["circulating", 4, "Circulate and condition mud"]], npt: { category: "logistics", vendor: "Coral Mud Systems", description: "Barite truck delayed at base; drilling suspended to hold mud weight." } },
  { depth: 5000, section: 2, mud: 10.5, losses: 0, bha: BHA2, remarks: "Section TD at 5,000 ft.", lines: [["drilling", 10, "Drill 12-1/4\" hole 4,750-5,000 ft"], ["circulating", 4, "Circulate hole clean"], ["tripping", 10, "Wiper trip, POOH"]] },
  { depth: 5000, section: 2, mud: 10.5, losses: 0, bha: BHA2, remarks: "Ran 9-5/8\" casing.", lines: [["casing", 20, "Run 9-5/8\" casing to 4,995 ft"], ["circulating", 4, "Circulate casing volume"]] },
  { depth: 5000, section: 2, mud: 10.5, losses: 0, bha: BHA2, remarks: "Cement unit late to site.", lines: [["npt", 3, "Wait on cement unit"], ["cementing", 7, "Cement 9-5/8\" casing"], ["other", 14, "WOC, nipple up, test BOP"]], npt: { category: "waiting", vendor: "Benfield Cementing", description: "Cement unit arrived 3 h after the agreed time." } },
  { depth: 5400, section: 3, mud: 10.6, losses: 0, bha: BHA3, remarks: "Drilled out, started 8-1/2\" section.", lines: [["tripping", 6, "RIH with 8-1/2\" BHA"], ["drilling", 4, "Drill shoe track, FIT 14.2 ppg EMW"], ["drilling", 12, "Drill 8-1/2\" hole to 5,400 ft"], ["circulating", 2, "Circulate"]] },
  { depth: 6100, section: 3, mud: 10.8, losses: 40, bha: BHA3, remarks: "Partial losses at 5,900 ft, cured with LCM pill.", lines: [["drilling", 18, "Drill 8-1/2\" hole 5,400-6,100 ft"], ["npt", 2.5, "Partial losses, pump LCM pill"], ["circulating", 3.5, "Circulate and monitor"]] },
];

function buildReports() {
  const reports: DailyReport[] = [];
  const activities: Activity[] = [];
  const nptEvents: NptEvent[] = [];
  let previousDepth = 0;

  days.forEach((spec, i) => {
    const day = i + 1;
    const reportId = uuid(1000 + day);
    const reportDate = addDays(well.spudDate, day);
    reports.push({
      id: reportId,
      wellId: WELL_ID,
      reportDate,
      depth0600Ft: spec.depth,
      footageFt: spec.depth - previousDepth,
      sectionId: sectionId(spec.section),
      mudWeightPpg: spec.mud,
      lossesBbl: spec.losses,
      bitBha: spec.bha,
      remarks: spec.remarks,
    });
    previousDepth = spec.depth;

    // Lay the lines end to end from 06:00 on the report clock.
    let clock = 6 * 60;
    const hhmm = (mins: number) => {
      const m = ((mins % 1440) + 1440) % 1440;
      return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    };
    // Minutes since midnight of the day before the report date.
    const dateAt = (mins: number) => (mins < 1440 ? addDays(reportDate, -1) : reportDate);
    spec.lines.forEach(([code, hours, description], j) => {
      const start = clock;
      const fromTime = hhmm(clock);
      clock += Math.round(hours * 60);
      const toTime = hhmm(clock);
      activities.push({
        id: uuid(2_000_000 + day * 100 + j),
        reportId,
        fromTime,
        toTime,
        hours: hoursBetween(fromTime, toTime),
        code,
        description,
      });

      // The report's NPT line carries the event's times. Day 14 has an NPT
      // line but no event on purpose: it shows the "unclassified" fallback.
      if (code === "npt" && spec.npt) {
        nptEvents.push({
          id: uuid(3_000_000 + day),
          wellId: WELL_ID,
          reportId,
          startAt: `${dateAt(start)}T${fromTime}:00Z`,
          endAt: `${dateAt(clock)}T${toTime}:00Z`,
          hours,
          category: spec.npt.category,
          vendor: spec.npt.vendor,
          description: spec.npt.description,
        });
      }
    });
  });

  return { reports, activities, nptEvents };
}

/** A fresh copy of the demo well's data, safe to mutate. */
export function demoWell(): WellData {
  return structuredClone({ well, sections, plan, ...buildReports() });
}
