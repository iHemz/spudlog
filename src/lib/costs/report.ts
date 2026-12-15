/**
 * Everything the cost screens, the cost export and the printable cost report
 * show, worked out once from the same rows, so they always agree. Pure.
 */
import { lookahead } from "../drilling/calc";
import type { WellData } from "../drilling/types";
import { formatMoney } from "../format";
import { afeSummary, type AfeLine } from "./afe";
import { cashPlan, type CashPlan } from "./cashPlan";
import type { Contract, Vendor } from "./contracts";
import type { CostLine } from "./costLines";
import { costDashboard, type CostDashboard } from "./dashboard";
import { ticketCheck, type TicketIssue } from "./ticketCheck";

export interface CostInputs {
  well: WellData;
  afe: { lines: AfeLine[]; fxRateUsdNgn: number | null; overrunWarnPct: number };
  vendors: Vendor[];
  contracts: Contract[];
  lines: CostLine[];
}

export interface CostReport {
  dashboard: CostDashboard;
  cash: CashPlan;
  issues: TicketIssue[];
  projectedFinishDate: string | null;
}

export function costReport({ well, afe, vendors, contracts, lines }: CostInputs): CostReport {
  const dashboard = costDashboard(afe.lines, lines, afe.fxRateUsdNgn, afe.overrunWarnPct);
  const projectedFinishDate =
    well.reports.length && well.plan.length ? lookahead(well.well, well.plan, well.reports).projectedFinishDate : null;
  const afeTotal = afeSummary(afe.lines, afe.fxRateUsdNgn).totalNgn;
  const cash = cashPlan({
    lines,
    contracts,
    fxRateUsdNgn: afe.fxRateUsdNgn,
    afeTotal: Number.isFinite(afeTotal) ? afeTotal : dashboard.budget,
    lastReportDate: well.reports.at(-1)?.reportDate ?? null,
    projectedFinishDate,
  });
  const issues = ticketCheck({
    lines,
    contracts,
    vendors,
    reports: well.reports,
    activities: well.activities,
    events: well.nptEvents,
    money: formatMoney,
  });
  return { dashboard, cash, issues, projectedFinishDate };
}
