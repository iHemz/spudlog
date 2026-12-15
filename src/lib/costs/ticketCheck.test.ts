import { describe, expect, it } from "vitest";
import type { Activity, NptEvent } from "../drilling/types";
import type { Contract, Vendor } from "./contracts";
import type { CostLine } from "./costLines";
import { ticketCheck } from "./ticketCheck";

const vendors: Vendor[] = [{ id: "v-rig", name: "Atlas Rig Services", serviceType: "Rig" }];
const rig: Contract = {
  id: "c-rig",
  vendorId: "v-rig",
  wellId: "w",
  bucket: "rig",
  description: "",
  dayRate: 18000,
  standbyRate: 15000,
  unitRates: { "rig move": 120000 },
  contractValue: null,
  currency: "USD",
  startDate: "2026-12-01",
  endDate: null,
};
const reports = [
  { id: "r1", reportDate: "2026-12-01", sectionId: null },
  { id: "r2", reportDate: "2026-12-02", sectionId: null },
];
const act = (reportId: string, code: Activity["code"], hours: number): Activity => ({ id: `${reportId}${code}`, reportId, fromTime: "", toTime: "", hours, code, description: "" });
const activities = [act("r1", "drilling", 24), act("r2", "drilling", 18), act("r2", "npt", 6)];
const events: NptEvent[] = [
  { id: "e", wellId: "w", reportId: "r2", startAt: "", endAt: "", hours: 4, category: "equipment", vendor: "Atlas Rig Services", description: "" },
];
let n = 0;
const line = (over: Partial<CostLine>): CostLine => ({
  id: `l${n++}`,
  wellId: "w",
  reportId: null,
  source: "import",
  costDate: "2026-12-01",
  vendorId: "v-rig",
  contractId: "c-rig",
  bucket: "rig",
  sectionId: null,
  description: "",
  rateItem: "day",
  quantity: 1,
  rate: 18000,
  amount: 18000,
  currency: "USD",
  status: "invoiced",
  ticketRef: "ATL-1",
  ...over,
});
const money = (a: number, c: string) => `${c === "USD" ? "$" : "₦"}${a.toLocaleString("en-US")}`;
const check = (lines: CostLine[]) => ticketCheck({ lines, contracts: [rig], vendors, reports, activities, events, money });

describe("ticketCheck", () => {
  it("passes a ticket that matches the contract and the DDR", () => {
    expect(check([line({})])).toEqual([]);
    // 2 Dec: 18 h operating, 2 h standby, 4 h the rig's own NPT at zero.
    expect(check([line({ costDate: "2026-12-02", quantity: 0.75 }), line({ costDate: "2026-12-02", rateItem: "standby", rate: 15000, quantity: 2 / 24 })])).toEqual([]);
  });

  it("flags a rate that isn't the contract's, and a day outside it", () => {
    const issues = check([line({ id: "x", rate: 19000, costDate: "2026-11-30" })]);
    expect(issues.map((i) => [i.kind, i.message])).toEqual([
      ["rate", "Charged $19,000; the contract's day rate is $18,000."],
      ["dates", "The contract doesn't cover 2026-11-30."],
      ["no_ddr", "No daily report for this day to check the charge against."],
    ]);
    expect(issues[0].lineIds).toEqual(["x"]);
  });

  it("flags charges the DDR doesn't support, naming the vendor's own NPT", () => {
    const issues = check([line({ id: "full", costDate: "2026-12-02" })]);
    expect(issues).toEqual([
      expect.objectContaining({
        kind: "ddr",
        severity: "error",
        lineIds: ["full"],
        message: "Billed 24 h at the day rate; the DDR shows 18 h operating, 6 h NPT; 4 h was NPT caused by Atlas Rig Services, at zero rate.",
      }),
    ]);
    expect(check([line({}), line({ rateItem: "standby", rate: 15000, quantity: 0.5, ticketRef: "ATL-2" })])[0].message).toBe("36 h billed for one day.");
  });

  it("flags the same ticket line twice, but not a ticket with a day and a standby line", () => {
    const issues = check([line({ id: "a" }), line({ id: "b" })]);
    expect(issues.find((i) => i.kind === "duplicate")).toMatchObject({ lineIds: ["a", "b"], message: "Ticket ATL-1 is charged 2 times for the same item." });
    expect(check([line({ costDate: "2026-12-02", quantity: 0.75 }), line({ costDate: "2026-12-02", rateItem: "standby", rate: 15000, quantity: 2 / 24 })]).some((i) => i.kind === "duplicate")).toBe(false);
  });

  it("flags a day counted twice, from the DDR and the ticket, pointing at the filled lines", () => {
    const issues = check([line({}), line({ id: "f", source: "ddr", reportId: "r1", status: "committed", ticketRef: "" })]);
    expect(issues).toEqual([expect.objectContaining({ kind: "double", lineIds: ["f"] })]);
  });

  it("leaves unit-rate charges and lines without a contract to the rate check only", () => {
    expect(check([line({ rateItem: "rig move", rate: 120000, quantity: 1 }), line({ contractId: null, rateItem: null, rate: 5 })])).toEqual([]);
  });
});
