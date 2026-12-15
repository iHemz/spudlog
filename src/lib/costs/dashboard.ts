/**
 * Spend against the AFE: by bucket with overrun flags, by section, and
 * cumulative by day. All in naira at the well's rate. Pure.
 *
 * Every cost line counts as spend, whatever its status: committed is money
 * the well owes, invoiced and paid are later stages of the same money.
 */
import { COST_BUCKETS, toNaira, type AfeLine, type CostBucket } from "./afe";
import type { CostLine } from "./costLines";

export type BucketFlag = "ok" | "warning" | "over" | "unbudgeted";

export interface BucketSpend {
  bucket: CostBucket;
  budget: number;
  spent: number;
  invoiced: number;
  paid: number;
  /** spent / budget; null when there's no budget. */
  used: number | null;
  remaining: number;
  flag: BucketFlag;
}

export interface SectionSpend {
  sectionId: string | null;
  budget: number;
  spent: number;
}

export interface SpendDay {
  date: string;
  spent: number;
  cumulative: number;
}

export interface CostDashboard {
  budget: number;
  spent: number;
  invoiced: number;
  paid: number;
  remaining: number;
  used: number | null;
  byBucket: BucketSpend[];
  /**
   * Budget and spend by hole section, within the buckets the AFE splits by
   * section (other buckets' lines carry a section too, but have no section
   * budget to compare with). Empty when the AFE splits nothing.
   */
  bySection: SectionSpend[];
  sectionBuckets: CostBucket[];
  byDay: SpendDay[];
  /** USD amounts left out because the well has no exchange rate. */
  unconvertedUsd: { budget: number; spent: number };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function flagFor(budget: number, spent: number, warnPct: number): BucketFlag {
  if (budget <= 0) return spent > 0 ? "unbudgeted" : "ok";
  if (spent > budget) return "over";
  if (spent >= (budget * warnPct) / 100) return "warning";
  return "ok";
}

export function costDashboard(afe: AfeLine[], lines: CostLine[], fxRateUsdNgn: number | null, warnPct: number): CostDashboard {
  const hasFx = fxRateUsdNgn !== null && fxRateUsdNgn > 0;
  const unconvertedUsd = { budget: 0, spent: 0 };
  const ngn = (amount: number, currency: "NGN" | "USD", kind: "budget" | "spent" | "section") => {
    if (currency === "USD" && !hasFx) {
      if (kind !== "section") unconvertedUsd[kind] += amount;
      return 0;
    }
    return toNaira(amount, currency, fxRateUsdNgn);
  };

  const budgets = new Map<CostBucket, number>();
  const sectionBudgets = new Map<string | null, number>();
  for (const l of afe) {
    const v = ngn(l.budgetAmount, l.currency, "budget");
    budgets.set(l.bucket, (budgets.get(l.bucket) ?? 0) + v);
  }
  const sectionBuckets = COST_BUCKETS.filter((b) => afe.some((l) => l.bucket === b && l.sectionId !== null));
  const split = new Set<CostBucket>(sectionBuckets);
  for (const l of afe) {
    if (split.has(l.bucket)) sectionBudgets.set(l.sectionId, (sectionBudgets.get(l.sectionId) ?? 0) + ngn(l.budgetAmount, l.currency, "section"));
  }

  const spend = new Map<CostBucket, { spent: number; invoiced: number; paid: number }>();
  const sectionSpent = new Map<string | null, number>();
  const daySpent = new Map<string, number>();
  for (const l of lines) {
    const v = ngn(l.amount, l.currency, "spent");
    const s = spend.get(l.bucket) ?? { spent: 0, invoiced: 0, paid: 0 };
    s.spent += v;
    if (l.status !== "committed") s.invoiced += v;
    if (l.status === "paid") s.paid += v;
    spend.set(l.bucket, s);
    if (split.has(l.bucket)) sectionSpent.set(l.sectionId, (sectionSpent.get(l.sectionId) ?? 0) + v);
    daySpent.set(l.costDate, (daySpent.get(l.costDate) ?? 0) + v);
  }

  const byBucket = COST_BUCKETS.filter((b) => budgets.has(b) || spend.has(b)).map((bucket): BucketSpend => {
    const budget = round2(budgets.get(bucket) ?? 0);
    const s = spend.get(bucket) ?? { spent: 0, invoiced: 0, paid: 0 };
    const spent = round2(s.spent);
    return {
      bucket,
      budget,
      spent,
      invoiced: round2(s.invoiced),
      paid: round2(s.paid),
      used: budget > 0 ? spent / budget : null,
      remaining: round2(budget - spent),
      flag: flagFor(budget, spent, warnPct),
    };
  });

  const sectionIds = [...new Set([...sectionBudgets.keys(), ...sectionSpent.keys()])];
  const bySection = sectionIds.map((sectionId) => ({
    sectionId,
    budget: round2(sectionBudgets.get(sectionId) ?? 0),
    spent: round2(sectionSpent.get(sectionId) ?? 0),
  }));

  let cumulative = 0;
  const byDay = [...daySpent.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, spent]) => {
      cumulative += spent;
      return { date, spent: round2(spent), cumulative: round2(cumulative) };
    });

  const total = (k: "budget" | "spent" | "invoiced" | "paid") => round2(byBucket.reduce((t, b) => t + b[k], 0));
  const budget = total("budget");
  const spent = total("spent");
  return {
    budget,
    spent,
    invoiced: total("invoiced"),
    paid: total("paid"),
    remaining: round2(budget - spent),
    used: budget > 0 ? spent / budget : null,
    byBucket,
    bySection,
    sectionBuckets,
    byDay,
    unconvertedUsd: { budget: round2(unconvertedUsd.budget), spent: round2(unconvertedUsd.spent) },
  };
}
