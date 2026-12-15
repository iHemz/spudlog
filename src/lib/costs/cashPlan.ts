/**
 * The cash plan: when the well's money goes out, by month, and the
 * estimated final cost. All in naira at the well's rate. Pure.
 *
 * - Paid lines count in the month of their cost date (there's no payment
 *   date yet).
 * - Invoiced and committed lines are due PAYMENT_TERMS_DAYS after their
 *   cost date.
 * - The forecast runs every day-rate contract from the day after the last
 *   report to the projected finish date (the lookahead), at the day rate,
 *   due on the same terms. Other future costs aren't known until they're
 *   entered as committed lines.
 */
import { addDays } from "../drilling/calc";
import { toNaira } from "./afe";
import { contractCovers, type Contract } from "./contracts";
import type { CostLine } from "./costLines";

export const PAYMENT_TERMS_DAYS = 30;

export interface CashMonth {
  /** "2026-12" */
  month: string;
  paid: number;
  invoiced: number;
  committed: number;
  forecast: number;
  total: number;
  cumulative: number;
}

export interface CashPlan {
  months: CashMonth[];
  spent: number;
  forecastTotal: number;
  /** Days forecast at day rates, after the last report. */
  forecastDays: number;
  estimatedFinalCost: number;
  /** Estimated final cost less the AFE: positive means over. */
  variance: number | null;
  /** Contracts and lines left out because they're in USD and the well has no rate. */
  unconverted: boolean;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const monthOf = (iso: string) => iso.slice(0, 7);

export function cashPlan(input: {
  lines: CostLine[];
  contracts: Contract[];
  fxRateUsdNgn: number | null;
  afeTotal: number;
  /** The last report's date; the forecast starts the day after. Null: no forecast. */
  lastReportDate: string | null;
  projectedFinishDate: string | null;
  termsDays?: number;
}): CashPlan {
  const terms = input.termsDays ?? PAYMENT_TERMS_DAYS;
  const hasFx = input.fxRateUsdNgn !== null && input.fxRateUsdNgn > 0;
  let unconverted = false;
  const ngn = (amount: number, currency: "NGN" | "USD") => {
    if (currency === "USD" && !hasFx) {
      unconverted = true;
      return 0;
    }
    return toNaira(amount, currency, input.fxRateUsdNgn);
  };

  const months = new Map<string, Omit<CashMonth, "total" | "cumulative">>();
  const bump = (month: string, k: "paid" | "invoiced" | "committed" | "forecast", v: number) => {
    const m = months.get(month) ?? { month, paid: 0, invoiced: 0, committed: 0, forecast: 0 };
    m[k] += v;
    months.set(month, m);
  };

  let spent = 0;
  for (const l of input.lines) {
    const v = ngn(l.amount, l.currency);
    spent += v;
    if (l.status === "paid") bump(monthOf(l.costDate), "paid", v);
    else bump(monthOf(addDays(l.costDate, terms)), l.status, v);
  }

  let forecastTotal = 0;
  let forecastDays = 0;
  const { lastReportDate: last, projectedFinishDate: finish } = input;
  if (last && finish && finish > last) {
    for (let day = addDays(last, 1); day <= finish; day = addDays(day, 1)) {
      forecastDays++;
      for (const c of input.contracts) {
        if (c.dayRate === null || !contractCovers(c, day)) continue;
        const v = ngn(c.dayRate, c.currency);
        forecastTotal += v;
        bump(monthOf(addDays(day, terms)), "forecast", v);
      }
    }
  }

  let cumulative = 0;
  const rows = [...months.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => {
      const total = m.paid + m.invoiced + m.committed + m.forecast;
      cumulative += total;
      return {
        month: m.month,
        paid: round2(m.paid),
        invoiced: round2(m.invoiced),
        committed: round2(m.committed),
        forecast: round2(m.forecast),
        total: round2(total),
        cumulative: round2(cumulative),
      };
    });

  const estimatedFinalCost = round2(spent + forecastTotal);
  return {
    months: rows,
    spent: round2(spent),
    forecastTotal: round2(forecastTotal),
    forecastDays,
    estimatedFinalCost,
    variance: input.afeTotal > 0 ? round2(estimatedFinalCost - input.afeTotal) : null,
    unconverted,
  };
}

/** "2026-12" → "Dec 2026" */
export const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
