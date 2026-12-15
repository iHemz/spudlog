import { describe, expect, it } from "vitest";
import { checkContract, contractCovers, contractRate, rateItems, type Contract, type ContractInput } from "./contracts";
import { checkCostLine, lineAmount, type CostLineInput } from "./costLines";

const rig: Contract = {
  id: "c1",
  vendorId: "v1",
  wellId: "w1",
  bucket: "rig",
  description: "Rig 12",
  dayRate: 18000,
  standbyRate: 15000,
  unitRates: { "rig move": 120000 },
  contractValue: null,
  currency: "USD",
  startDate: "2026-11-25",
  endDate: "2027-01-31",
};
const input = (over: Partial<ContractInput> = {}): ContractInput => {
  const { id: _id, wellId: _w, ...rest } = rig;
  void _id;
  void _w;
  return { ...rest, ...over };
};

describe("contracts", () => {
  it("lists what a cost line can charge", () => {
    expect(rateItems(rig)).toEqual([
      { item: "day", label: "Day rate", rate: 18000 },
      { item: "standby", label: "Standby rate", rate: 15000 },
      { item: "rig move", label: "rig move", rate: 120000 },
    ]);
    expect(contractRate(rig, "standby")).toBe(15000);
    expect(contractRate(rig, "per joint")).toBeNull();
    expect(contractRate(rig, null)).toBeNull();
  });

  it("covers dates inside its period, open-ended when a date is missing", () => {
    expect(contractCovers(rig, "2026-12-01")).toBe(true);
    expect(contractCovers(rig, "2026-11-24")).toBe(false);
    expect(contractCovers({ startDate: null, endDate: null }, "1999-01-01")).toBe(true);
  });

  it("needs a vendor and at least one rate or a value, with sane dates", () => {
    expect(checkContract(input())).toEqual([]);
    expect(checkContract(input({ dayRate: null, standbyRate: null, unitRates: {}, contractValue: 2_000_000 }))).toEqual([]);
    expect(checkContract(input({ vendorId: "", dayRate: null, standbyRate: null, unitRates: {} }))).toEqual([
      "Choose the vendor.",
      "Enter at least one rate, or the contract value.",
    ]);
    expect(checkContract(input({ dayRate: -1, endDate: "2026-11-01" }))).toEqual([
      "Rates and the contract value must be 0 or more.",
      "The end date is before the start date.",
    ]);
    expect(checkContract(input({ unitRates: { Day: 1, " ": 2 } }))).toEqual([
      'Call the "Day" unit rate something else: day and standby rates have their own fields.',
      'Every unit rate needs a name, e.g. "per joint run".',
    ]);
  });
});

describe("cost lines", () => {
  const line = (over: Partial<CostLineInput> = {}): CostLineInput => ({
    costDate: "2026-12-01",
    vendorId: "v1",
    contractId: "c1",
    bucket: "rig",
    sectionId: null,
    description: "",
    rateItem: "day",
    quantity: 1,
    rate: 18000,
    currency: "USD",
    status: "committed",
    ticketRef: "",
    ...over,
  });

  it("rounds amounts the way the database does", () => {
    expect(lineAmount(0.75, 18000)).toBe(13500);
    expect(lineAmount(3, 333.333)).toBe(1000);
    expect(lineAmount(1.005, 100)).toBe(100.5);
  });

  it("accepts a line that fits its contract, and a manual line with no contract", () => {
    expect(checkCostLine(line(), rig)).toEqual([]);
    expect(checkCostLine(line({ contractId: null, vendorId: null, rateItem: null, currency: "NGN" }), null)).toEqual([]);
  });

  it("checks a line against its contract: vendor, dates, rate item and currency", () => {
    expect(checkCostLine(line({ vendorId: "v2", costDate: "2027-02-01", rateItem: "per joint", currency: "NGN" }), rig)).toEqual([
      "That contract belongs to another vendor.",
      "The contract doesn't cover 2027-02-01.",
      'The contract has no "per joint" rate.',
      "The contract is in USD.",
    ]);
  });

  it("needs a date, a positive quantity and a rate of 0 or more", () => {
    expect(checkCostLine(line({ costDate: "", quantity: 0, rate: Number.NaN }), null)).toEqual([
      "Enter the date.",
      "The quantity must be more than 0.",
      "The rate must be 0 or more.",
    ]);
  });
});
