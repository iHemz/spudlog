import { describe, expect, it } from "vitest";
import type { AfeLine } from "./afe";
import type { CostLine } from "./costLines";
import { costDashboard, flagFor } from "./dashboard";

const afe: AfeLine[] = [
  { bucket: "rig", sectionId: null, budgetAmount: 100_000, currency: "USD" }, // ₦150m at 1,500
  { bucket: "mud", sectionId: "s1", budgetAmount: 20_000_000, currency: "NGN" },
  { bucket: "mud", sectionId: "s2", budgetAmount: 30_000_000, currency: "NGN" },
  { bucket: "cement", sectionId: null, budgetAmount: 10_000_000, currency: "NGN" },
];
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
  line({ bucket: "rig", amount: 60_000, currency: "USD", status: "paid", costDate: "2026-12-02" }), // ₦90m
  line({ bucket: "rig", amount: 35_000, currency: "USD", status: "invoiced", costDate: "2026-12-01" }), // ₦52.5m → 95%
  line({ bucket: "mud", sectionId: "s1", amount: 25_000_000, costDate: "2026-12-02" }), // section s1 over its 20m
  line({ bucket: "security_community", amount: 2_000_000, costDate: "2026-12-03" }),
];

describe("flagFor", () => {
  it("flags warning from the warn level, over past 100%, and spend with no budget", () => {
    expect(flagFor(100, 89, 90)).toBe("ok");
    expect(flagFor(100, 90, 90)).toBe("warning");
    expect(flagFor(100, 100, 90)).toBe("warning");
    expect(flagFor(100, 100.01, 90)).toBe("over");
    expect(flagFor(0, 1, 90)).toBe("unbudgeted");
    expect(flagFor(0, 0, 90)).toBe("ok");
  });
});

describe("costDashboard", () => {
  const d = costDashboard(afe, lines, 1500, 90);

  it("totals spend, invoiced and paid against the AFE in naira", () => {
    expect([d.budget, d.spent, d.invoiced, d.paid, d.remaining]).toEqual([210_000_000, 169_500_000, 142_500_000, 90_000_000, 40_500_000]);
    expect(d.used).toBeCloseTo(0.807, 3);
  });

  it("flags each bucket, in bucket order, including spend with no budget", () => {
    expect(d.byBucket.map((b) => [b.bucket, b.budget, b.spent, b.flag])).toEqual([
      ["rig", 150_000_000, 142_500_000, "warning"],
      ["mud", 50_000_000, 25_000_000, "ok"],
      ["cement", 10_000_000, 0, "ok"],
      ["security_community", 0, 2_000_000, "unbudgeted"],
    ]);
    expect(d.byBucket[0].used).toBeCloseTo(0.95, 5);
    expect(d.byBucket[3].used).toBeNull();
  });

  it("compares by section only within the buckets the AFE splits by section", () => {
    const withRigSection = [...lines, line({ bucket: "rig", sectionId: "s1", amount: 1_000, currency: "USD" })];
    const x = costDashboard(afe, withRigSection, 1500, 90);
    expect(x.sectionBuckets).toEqual(["mud"]);
    // The rig line in s1 isn't counted against s1's mud budget.
    expect(x.bySection).toEqual([
      { sectionId: "s1", budget: 20_000_000, spent: 25_000_000 },
      { sectionId: "s2", budget: 30_000_000, spent: 0 },
    ]);
    expect(costDashboard(afe.filter((l) => !l.sectionId), lines, 1500, 90).bySection).toEqual([]);
  });

  it("adds up spend by day", () => {
    expect(d.byDay).toEqual([
      { date: "2026-12-01", spent: 52_500_000, cumulative: 52_500_000 },
      { date: "2026-12-02", spent: 115_000_000, cumulative: 167_500_000 },
      { date: "2026-12-03", spent: 2_000_000, cumulative: 169_500_000 },
    ]);
  });

  it("leaves USD out, and says how much, when there's no exchange rate", () => {
    const x = costDashboard(afe, lines, null, 90);
    expect(x.unconvertedUsd).toEqual({ budget: 100_000, spent: 95_000 });
    expect([x.budget, x.spent]).toEqual([60_000_000, 27_000_000]);
  });
});
