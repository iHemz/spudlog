import { describe, expect, it } from "vitest";
import { cashPlan, monthLabel } from "./cashPlan";
import type { Contract } from "./contracts";
import type { CostLine } from "./costLines";

const rig: Contract = {
  id: "c",
  vendorId: "v",
  wellId: "w",
  bucket: "rig",
  description: "",
  dayRate: 10_000,
  standbyRate: 8_000,
  unitRates: {},
  contractValue: null,
  currency: "USD",
  startDate: null,
  endDate: "2027-01-03",
};
const mud: Contract = { ...rig, id: "m", bucket: "mud", dayRate: null, standbyRate: null, unitRates: { sack: 1 }, currency: "NGN", endDate: null };
let n = 0;
const line = (over: Partial<CostLine>): CostLine => ({
  id: `l${n++}`,
  wellId: "w",
  reportId: null,
  source: "manual",
  costDate: "2026-12-01",
  vendorId: null,
  contractId: null,
  bucket: "rig",
  sectionId: null,
  description: "",
  rateItem: null,
  quantity: 1,
  rate: 0,
  amount: 0,
  currency: "NGN",
  status: "committed",
  ticketRef: "",
  ...over,
});
const lines = [
  line({ amount: 1_000_000, status: "paid", costDate: "2026-12-05" }), // Dec, paid
  line({ amount: 2_000_000, status: "invoiced", costDate: "2026-12-10" }), // due 9 Jan
  line({ amount: 1_000, currency: "USD", status: "committed", costDate: "2026-12-01" }), // ₦1.5m due 31 Dec
];

describe("cashPlan", () => {
  const plan = cashPlan({ lines, contracts: [rig, mud], fxRateUsdNgn: 1500, afeTotal: 100_000_000, lastReportDate: "2026-12-28", projectedFinishDate: "2027-01-05" });

  it("forecasts day-rate contracts from the last report to the projected finish, within their dates", () => {
    // 29 Dec – 5 Jan is 8 days; the rig contract ends 3 Jan, so 6 days at $10,000.
    expect(plan.forecastDays).toBe(8);
    expect(plan.forecastTotal).toBe(90_000_000);
  });

  it("puts paid money in its month and the rest 30 days after the cost", () => {
    expect(plan.months).toEqual([
      { month: "2026-12", paid: 1_000_000, invoiced: 0, committed: 1_500_000, forecast: 0, total: 2_500_000, cumulative: 2_500_000 },
      // 29–31 Dec forecast falls due 28–30 Jan; 1–3 Jan due 31 Jan – 2 Feb.
      { month: "2027-01", paid: 0, invoiced: 2_000_000, committed: 0, forecast: 60_000_000, total: 62_000_000, cumulative: 64_500_000 },
      { month: "2027-02", paid: 0, invoiced: 0, committed: 0, forecast: 30_000_000, total: 30_000_000, cumulative: 94_500_000 },
    ]);
  });

  it("estimates the final cost against the AFE", () => {
    expect([plan.spent, plan.estimatedFinalCost, plan.variance]).toEqual([4_500_000, 94_500_000, -5_500_000]);
    expect(cashPlan({ lines, contracts: [], fxRateUsdNgn: 1500, afeTotal: 0, lastReportDate: null, projectedFinishDate: null }).variance).toBeNull();
  });

  it("leaves USD out without an exchange rate, and says so", () => {
    const p = cashPlan({ lines, contracts: [rig], fxRateUsdNgn: null, afeTotal: 1, lastReportDate: "2026-12-28", projectedFinishDate: "2027-01-05" });
    expect([p.unconverted, p.spent, p.forecastTotal]).toEqual([true, 3_000_000, 0]);
  });

  it("labels months", () => {
    expect(monthLabel("2027-01")).toBe("Jan 2027");
  });
});
