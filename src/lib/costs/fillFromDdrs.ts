/**
 * "Fill from DDRs": each daily report's 24 hours become cost lines on the
 * contracts with a day or standby rate that cover its date. Pure.
 *
 * - NPT hours on the report (its NPT lines, or its NPT events if they log
 *   more) are charged at the standby rate; the rest of the day at the day
 *   rate. A contract with no standby rate charges NPT at the day rate.
 * - NPT logged against the contract's own vendor (an NPT event naming it) is
 *   not charged: a rig's own breakdown is usually zero rate.
 * - Quantities are in days (hours / 24), to 8 decimals like the database,
 *   so 20 h of an $18,000 day rate is $15,000.00.
 *
 * Re-running is safe: lines already filled for a report and contract are
 * left alone when unchanged, replaced when the report or contract changed,
 * and never touched once invoiced or paid. A day whose day or standby
 * charge is already recorded from the vendor's ticket isn't filled.
 */
import type { Activity, DailyReport, NptEvent } from "../drilling/types";
import type { CostBucket, Currency } from "./afe";
import { contractCovers, type Contract, type Vendor } from "./contracts";
import type { CostLine } from "./costLines";

export interface FilledLine {
  reportId: string;
  costDate: string;
  contractId: string;
  vendorId: string;
  bucket: CostBucket;
  sectionId: string | null;
  rateItem: "day" | "standby";
  /** Days, to 8 decimals. */
  quantity: number;
  rate: number;
  currency: Currency;
  description: string;
}

export interface DayCharge {
  reportId: string;
  costDate: string;
  contractId: string;
  lines: FilledLine[];
  /** Vendor's own NPT, charged at zero. */
  zeroRateHours: number;
  /**
   * What happens on save. "billed": the vendor's own ticket for the day is
   * recorded, so nothing is filled and earlier filled lines are removed.
   */
  action: "new" | "unchanged" | "replace" | "locked" | "billed";
  /** Ids of earlier filled lines this replaces (or that block it, when locked). */
  existingIds: string[];
}

export interface FillPlan {
  days: DayCharge[];
  /** Earlier filled lines whose report or contract no longer yields a charge; removed on save unless invoiced or paid. */
  stale: string[];
  /** Notes for the reader, e.g. a report with no time logged. */
  notes: string[];
}

const DAY_HOURS = 24;
const round8 = (n: number) => Math.round(n * 1e8) / 1e8;
const round2 = (n: number) => Math.round(n * 100) / 100;
const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();
const fmtH = (h: number) => `${round2(h)} h`;

/** NPT hours on a report: its NPT lines, or its NPT events if they log more. */
export function reportNptHours(reportId: string, activities: Activity[], events: NptEvent[]): number {
  const lines = activities.filter((a) => a.reportId === reportId && a.code === "npt").reduce((s, a) => s + a.hours, 0);
  const logged = events.filter((e) => e.reportId === reportId).reduce((s, e) => s + e.hours, 0);
  return Math.min(DAY_HOURS, Math.max(lines, logged));
}

/** The lines one report day charges on one contract. */
export function chargeDay(
  report: Pick<DailyReport, "id" | "reportDate" | "sectionId">,
  contract: Contract,
  vendorName: string,
  nptHours: number,
  events: NptEvent[],
): { lines: FilledLine[]; zeroRateHours: number } {
  const own = events
    .filter((e) => e.reportId === report.id && norm(e.vendor) !== "" && norm(e.vendor) === norm(vendorName))
    .reduce((s, e) => s + e.hours, 0);
  const zeroRateHours = Math.min(own, nptHours);
  const standbyHours = nptHours - zeroRateHours;
  const operatingHours = DAY_HOURS - nptHours;

  const base = {
    reportId: report.id,
    costDate: report.reportDate,
    contractId: contract.id,
    vendorId: contract.vendorId,
    bucket: contract.bucket,
    sectionId: report.sectionId,
    currency: contract.currency,
  };
  const lines: FilledLine[] = [];
  const add = (rateItem: "day" | "standby", rate: number, hours: number, description: string) => {
    const quantity = round8(hours / DAY_HOURS);
    if (quantity <= 0) return;
    const same = lines.find((l) => l.rateItem === rateItem && l.rate === rate);
    if (same) {
      same.quantity = round8(same.quantity + quantity);
      same.description += `; ${description}`;
    } else lines.push({ ...base, rateItem, rate, quantity, description });
  };

  if (contract.dayRate !== null) add("day", contract.dayRate, operatingHours, `Operating ${fmtH(operatingHours)}`);
  if (contract.standbyRate !== null) add("standby", contract.standbyRate, standbyHours, `NPT at standby ${fmtH(standbyHours)}`);
  else if (contract.dayRate !== null) add("day", contract.dayRate, standbyHours, `NPT at day rate ${fmtH(standbyHours)}`);
  return { lines, zeroRateHours: round2(zeroRateHours) };
}

const sameLines = (a: FilledLine[], b: Pick<CostLine, "rateItem" | "quantity" | "rate">[]) => {
  const key = (l: { rateItem: string | null; quantity: number; rate: number }) => `${l.rateItem}|${round8(l.quantity)}|${round2(l.rate)}`;
  const ka = a.map(key).sort();
  const kb = b.map(key).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i]);
};

export function planFill(input: {
  reports: Pick<DailyReport, "id" | "reportDate" | "sectionId">[];
  activities: Activity[];
  events: NptEvent[];
  contracts: Contract[];
  vendors: Vendor[];
  /** All cost lines on the well; only source 'ddr' ones are looked at. */
  existing: CostLine[];
  from?: string | null;
  to?: string | null;
}): FillPlan {
  const vendorName = new Map(input.vendors.map((v) => [v.id, v.name]));
  const timed = input.contracts.filter((c) => c.dayRate !== null || c.standbyRate !== null);
  const inRange = (d: string) => (!input.from || d >= input.from) && (!input.to || d <= input.to);
  const reports = input.reports.filter((r) => inRange(r.reportDate)).sort((a, b) => a.reportDate.localeCompare(b.reportDate));
  const filled = input.existing.filter((l) => l.source === "ddr" && l.reportId);
  const ticketed = new Set(
    input.existing
      .filter((l) => l.source !== "ddr" && l.contractId && (l.rateItem === "day" || l.rateItem === "standby"))
      .map((l) => `${l.contractId}|${l.costDate}`),
  );
  const notes: string[] = [];
  const days: DayCharge[] = [];
  const claimed = new Set<string>();

  if (!timed.length) notes.push("No contract on this well has a day or standby rate.");

  for (const r of reports) {
    const logged = input.activities.filter((a) => a.reportId === r.id).reduce((s, a) => s + a.hours, 0);
    if (logged === 0) {
      notes.push(`${r.reportDate}: no time logged on the report, so nothing is charged.`);
      continue;
    }
    const npt = reportNptHours(r.id, input.activities, input.events);
    for (const c of timed) {
      if (!contractCovers(c, r.reportDate)) continue;
      const { lines, zeroRateHours } = chargeDay(r, c, vendorName.get(c.vendorId) ?? "", npt, input.events);
      const before = filled.filter((l) => l.reportId === r.id && l.contractId === c.id);
      before.forEach((l) => claimed.add(l.id));
      const existingIds = before.map((l) => l.id);
      const action: DayCharge["action"] = before.some((l) => l.status !== "committed")
        ? "locked"
        : ticketed.has(`${c.id}|${r.reportDate}`)
          ? "billed"
          : before.length === 0
            ? "new"
            : sameLines(lines, before)
              ? "unchanged"
              : "replace";
      days.push({ reportId: r.id, costDate: r.reportDate, contractId: c.id, lines: action === "billed" ? [] : lines, zeroRateHours, action, existingIds });
    }
  }

  // Filled lines in range that no longer match a report and contract (e.g. the contract's dates changed).
  const stale = filled.filter((l) => !claimed.has(l.id) && l.status === "committed" && inRange(l.costDate)).map((l) => l.id);
  return { days, stale, notes };
}

/** What a save would do, for the preview and the confirmation. */
export function fillSummary(plan: FillPlan) {
  const count = (a: DayCharge["action"]) => plan.days.filter((d) => d.action === a).length;
  const toWrite = plan.days.filter((d) => d.action === "new" || d.action === "replace");
  const billedIds = plan.days.filter((d) => d.action === "billed").flatMap((d) => d.existingIds);
  return {
    newDays: count("new"),
    billed: count("billed"),
    replaced: count("replace"),
    unchanged: count("unchanged"),
    locked: count("locked"),
    lines: toWrite.flatMap((d) => d.lines),
    removed: plan.stale.length + billedIds.length,
    deleteIds: [...toWrite.flatMap((d) => d.existingIds), ...billedIds, ...plan.stale],
  };
}
