import { describe, expect, it } from "vitest";
import type { Activity, NptEvent } from "../drilling/types";
import type { Contract, Vendor } from "./contracts";
import type { CostLine } from "./costLines";
import { chargeDay, fillSummary, planFill, reportNptHours } from "./fillFromDdrs";

const vendors: Vendor[] = [
  { id: "v-rig", name: "Atlas Rig Services", serviceType: "Rig" },
  { id: "v-mud", name: "Coral Mud Systems", serviceType: "Mud" },
];
const contract = (over: Partial<Contract>): Contract => ({
  id: "c-rig",
  vendorId: "v-rig",
  wellId: "w",
  bucket: "rig",
  description: "",
  dayRate: 18000,
  standbyRate: 15000,
  unitRates: {},
  contractValue: null,
  currency: "USD",
  startDate: null,
  endDate: null,
  ...over,
});
const rig = contract({});
const mud = contract({ id: "c-mud", vendorId: "v-mud", bucket: "mud", dayRate: 2_000_000, standbyRate: null, currency: "NGN" });

const act = (reportId: string, code: Activity["code"], hours: number): Activity => ({
  id: `${reportId}-${code}-${hours}`,
  reportId,
  fromTime: "06:00",
  toTime: "06:00",
  hours,
  code,
  description: "",
});
const event = (reportId: string, hours: number, vendor: string | null): NptEvent => ({
  id: `${reportId}-e-${hours}`,
  wellId: "w",
  reportId,
  startAt: "",
  endAt: "",
  hours,
  category: "equipment",
  vendor,
  description: "",
});

const reports = [
  { id: "r1", reportDate: "2026-12-01", sectionId: "s1" },
  { id: "r2", reportDate: "2026-12-02", sectionId: "s1" },
  { id: "r3", reportDate: "2026-12-03", sectionId: "s2" },
];
const activities = [
  act("r1", "drilling", 24),
  act("r2", "drilling", 18),
  act("r2", "npt", 6), // 6 h NPT: 4 h the rig's own fault, 2 h waiting on mud
  act("r3", "drilling", 21),
  act("r3", "npt", 3),
];
const events = [event("r2", 4, " atlas rig services"), event("r2", 2, "Coral Mud Systems"), event("r3", 3, null)];

describe("reportNptHours", () => {
  it("takes the larger of the NPT lines and the NPT events, up to a day", () => {
    expect(reportNptHours("r2", activities, events)).toBe(6);
    expect(reportNptHours("r1", activities, [event("r1", 2, null)])).toBe(2);
    expect(reportNptHours("r1", [act("r1", "npt", 30)], [])).toBe(24);
  });
});

describe("chargeDay", () => {
  it("charges a clean day at the day rate", () => {
    const { lines, zeroRateHours } = chargeDay(reports[0], rig, "Atlas Rig Services", 0, events);
    expect(zeroRateHours).toBe(0);
    expect(lines).toEqual([
      expect.objectContaining({ rateItem: "day", quantity: 1, rate: 18000, bucket: "rig", sectionId: "s1", currency: "USD", description: "Operating 24 h" }),
    ]);
  });

  it("charges NPT at standby, and the vendor's own NPT at zero", () => {
    const { lines, zeroRateHours } = chargeDay(reports[1], rig, "Atlas Rig Services", 6, events);
    expect(zeroRateHours).toBe(4);
    expect(lines.map((l) => [l.rateItem, l.quantity, l.rate])).toEqual([
      ["day", 0.75, 18000], // 18 h
      ["standby", 0.08333333, 15000], // the 2 h waiting on mud
    ]);
  });

  it("keeps a part day's charge exact to the cent", () => {
    const { lines } = chargeDay(reports[1], rig, "Atlas Rig Services", 4, events.slice(0, 1));
    expect(lines.map((l) => [l.quantity, Math.round(l.quantity * l.rate * 100) / 100])).toEqual([[0.83333333, 15000]]);
  });

  it("charges NPT at the day rate when there's no standby rate, in one line", () => {
    const { lines } = chargeDay(reports[2], mud, "Coral Mud Systems", 3, events);
    expect(lines).toEqual([expect.objectContaining({ rateItem: "day", quantity: 1, description: "Operating 21 h; NPT at day rate 3 h" })]);
  });

  it("charges nothing for a day that was all the vendor's own NPT, without a standby rate line", () => {
    const { lines, zeroRateHours } = chargeDay(reports[0], rig, "Atlas Rig Services", 24, [event("r1", 24, "Atlas Rig Services")]);
    expect(lines).toEqual([]);
    expect(zeroRateHours).toBe(24);
  });
});

describe("planFill", () => {
  const filled = (over: Partial<CostLine>): CostLine => ({
    id: "x",
    wellId: "w",
    reportId: "r1",
    source: "ddr",
    costDate: "2026-12-01",
    vendorId: "v-rig",
    contractId: "c-rig",
    bucket: "rig",
    sectionId: "s1",
    description: "",
    rateItem: "day",
    quantity: 1,
    rate: 18000,
    amount: 18000,
    currency: "USD",
    status: "committed",
    ticketRef: "",
    ...over,
  });

  it("plans every report on every timed contract that covers its date", () => {
    const plan = planFill({
      reports,
      activities,
      events,
      contracts: [rig, contract({ id: "c-late", startDate: "2026-12-03" }), contract({ id: "c-units", dayRate: null, standbyRate: null, unitRates: { x: 1 } })],
      vendors,
      existing: [],
    });
    expect(plan.days.map((d) => `${d.costDate} ${d.contractId} ${d.action}`)).toEqual([
      "2026-12-01 c-rig new",
      "2026-12-02 c-rig new",
      "2026-12-03 c-rig new",
      "2026-12-03 c-late new",
    ]);
    const s = fillSummary(plan);
    expect(s.newDays).toBe(4);
    expect(s.lines).toHaveLength(7); // c-rig: r1 one line, r2 and r3 day + standby; c-late: r3 day + standby
  });

  it("leaves unchanged days alone, replaces changed ones and never touches invoiced ones", () => {
    const plan = planFill({
      reports,
      activities,
      events,
      contracts: [rig],
      vendors,
      existing: [
        filled({ id: "a" }), // r1 unchanged
        filled({ id: "b", reportId: "r2", costDate: "2026-12-02", quantity: 1 }), // r2 was a full day before the NPT was logged
        filled({ id: "c", reportId: "r3", costDate: "2026-12-03", status: "invoiced" }),
        filled({ id: "d", contractId: "c-old", costDate: "2026-12-02", reportId: "r2" }), // a contract since deleted or re-dated
        filled({ id: "e", source: "manual", reportId: null, contractId: null, rateItem: null }), // a manual cost, not a day charge
      ],
    });
    expect(plan.days.map((d) => `${d.reportId} ${d.action} ${d.existingIds}`)).toEqual(["r1 unchanged a", "r2 replace b", "r3 locked c"]);
    expect(plan.stale).toEqual(["d"]);
    const s = fillSummary(plan);
    expect([s.newDays, s.replaced, s.unchanged, s.locked, s.removed]).toEqual([0, 1, 1, 1, 1]);
    expect(s.deleteIds).toEqual(["b", "d"]);
    expect(s.lines.map((l) => l.reportId)).toEqual(["r2", "r2"]);
  });

  it("doesn't fill a day the vendor's own ticket already charges, and removes what was filled", () => {
    const plan = planFill({
      reports,
      activities,
      events,
      contracts: [rig],
      vendors,
      existing: [filled({ id: "a" }), filled({ id: "t", source: "import", ticketRef: "ATL-1" })],
    });
    const r1 = plan.days.find((d) => d.reportId === "r1")!;
    expect([r1.action, r1.lines, r1.existingIds]).toEqual(["billed", [], ["a"]]);
    const s = fillSummary(plan);
    expect([s.newDays, s.billed, s.removed]).toEqual([2, 1, 1]);
    expect(s.deleteIds).toEqual(["a"]);
  });

  it("fills a date range only, and notes reports with no time and wells with no timed contract", () => {
    const plan = planFill({
      reports: [...reports, { id: "r4", reportDate: "2026-12-04", sectionId: null }],
      activities,
      events,
      contracts: [rig],
      vendors,
      existing: [],
      from: "2026-12-02",
      to: "2026-12-04",
    });
    expect(plan.days.map((d) => d.reportId)).toEqual(["r2", "r3"]);
    expect(plan.notes).toEqual(["2026-12-04: no time logged on the report, so nothing is charged."]);
    expect(planFill({ reports, activities, events, contracts: [], vendors, existing: [] }).notes).toEqual([
      "No contract on this well has a day or standby rate.",
    ]);
  });
});
