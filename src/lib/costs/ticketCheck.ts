/**
 * The ticket check: each vendor charge against its contract and against the
 * daily reports. Pure.
 *
 * - Rate: the line's rate must be the contract's rate for that item.
 * - Dates: the contract must cover the day.
 * - Duplicates: the same ticket charged twice, line for line.
 * - DDR: day and standby charges on a contract may not exceed what the
 *   day's report supports (see fillFromDdrs: operating hours at the day
 *   rate, NPT at standby, the vendor's own NPT at zero).
 * - Counted twice: a day filled from the DDR and also entered from the
 *   vendor's ticket.
 */
import type { Activity, DailyReport, NptEvent } from "../drilling/types";
import { contractCovers, contractRate, type Contract, type Vendor } from "./contracts";
import type { CostLine } from "./costLines";
import { chargeDay, reportNptHours } from "./fillFromDdrs";

export type IssueKind = "rate" | "dates" | "duplicate" | "ddr" | "no_ddr" | "double";

export interface TicketIssue {
  kind: IssueKind;
  severity: "error" | "warning";
  date: string;
  vendorId: string | null;
  lineIds: string[];
  message: string;
}

const DAY_HOURS = 24;
/** About a minute, in days. */
const TOLERANCE = 0.0007;
const TIMED = ["day", "standby"];
const hours = (days: number) => `${Math.round(days * DAY_HOURS * 100) / 100} h`;
const norm = (s: string) => s.trim().toLowerCase();

export function ticketCheck(input: {
  lines: CostLine[];
  contracts: Contract[];
  vendors: Vendor[];
  reports: Pick<DailyReport, "id" | "reportDate" | "sectionId">[];
  activities: Activity[];
  events: NptEvent[];
  money: (amount: number, currency: "NGN" | "USD") => string;
}): TicketIssue[] {
  const { lines, money } = input;
  const contracts = new Map(input.contracts.map((c) => [c.id, c]));
  const vendorName = new Map(input.vendors.map((v) => [v.id, v.name]));
  const reportOn = new Map(input.reports.map((r) => [r.reportDate, r]));
  const issues: TicketIssue[] = [];
  const add = (i: TicketIssue) => issues.push(i);

  // Rate and dates, line by line.
  for (const l of lines) {
    const c = l.contractId ? contracts.get(l.contractId) : undefined;
    if (!c || l.source === "ddr") continue;
    const base = { date: l.costDate, vendorId: l.vendorId, lineIds: [l.id] };
    const agreed = contractRate(c, l.rateItem);
    if (agreed !== null && Math.abs(agreed - l.rate) > 0.005) {
      const item = l.rateItem === "day" ? "day rate" : l.rateItem === "standby" ? "standby rate" : `"${l.rateItem}" rate`;
      add({ ...base, kind: "rate", severity: "error", message: `Charged ${money(l.rate, l.currency)}; the contract's ${item} is ${money(agreed, c.currency)}.` });
    }
    if (!contractCovers(c, l.costDate)) {
      add({ ...base, kind: "dates", severity: "error", message: `The contract doesn't cover ${l.costDate}.` });
    }
  }

  // The same ticket line twice.
  const seen = new Map<string, string[]>();
  for (const l of lines) {
    if (!l.ticketRef.trim() || l.source === "ddr") continue;
    const key = [l.vendorId, norm(l.ticketRef), l.costDate, l.rateItem, l.quantity, l.rate].join("|");
    seen.set(key, [...(seen.get(key) ?? []), l.id]);
  }
  for (const ids of seen.values()) {
    if (ids.length < 2) continue;
    const l = lines.find((x) => x.id === ids[0])!;
    add({ kind: "duplicate", severity: "error", date: l.costDate, vendorId: l.vendorId, lineIds: ids, message: `Ticket ${l.ticketRef} is charged ${ids.length} times for the same item.` });
  }

  // Day and standby charges per contract and day, against the DDR.
  const groups = new Map<string, CostLine[]>();
  for (const l of lines) {
    if (!l.contractId || !l.rateItem || !TIMED.includes(l.rateItem) || !contracts.has(l.contractId)) continue;
    const key = `${l.contractId}|${l.costDate}`;
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  for (const group of groups.values()) {
    const { costDate: date, contractId } = group[0];
    const c = contracts.get(contractId!)!;
    const vendorId = c.vendorId;
    const ticket = group.filter((l) => l.source !== "ddr");
    const filled = group.filter((l) => l.source === "ddr");
    if (ticket.length && filled.length) {
      add({
        kind: "double",
        severity: "error",
        date,
        vendorId,
        lineIds: filled.map((l) => l.id),
        message: "Counted twice: filled from the DDR and entered from the vendor's ticket. Keep the ticket and remove the filled lines.",
      });
    }
    if (!ticket.length) continue;

    const report = reportOn.get(date);
    if (!report) {
      add({ kind: "no_ddr", severity: "warning", date, vendorId, lineIds: ticket.map((l) => l.id), message: "No daily report for this day to check the charge against." });
      continue;
    }
    const npt = reportNptHours(report.id, input.activities, input.events);
    const expected = chargeDay(report, c, vendorName.get(vendorId) ?? "", npt, input.events);
    const supported = (item: string) => expected.lines.filter((l) => l.rateItem === item).reduce((s, l) => s + l.quantity, 0);
    const billed = (item: string) => ticket.filter((l) => l.rateItem === item).reduce((s, l) => s + l.quantity, 0);
    const total = billed("day") + billed("standby");
    const over = TIMED.filter((item) => billed(item) - supported(item) > TOLERANCE);
    if (total - 1 > TOLERANCE) {
      add({ kind: "ddr", severity: "error", date, vendorId, lineIds: ticket.map((l) => l.id), message: `${hours(total)} billed for one day.` });
    } else if (over.length) {
      const what = (item: string) => `${hours(billed(item))} at the ${item === "day" ? "day" : "standby"} rate`;
      const ddr = [`${hours(1 - npt / DAY_HOURS)} operating`, npt ? `${hours(npt / DAY_HOURS)} NPT` : ""].filter(Boolean).join(", ");
      const zero = expected.zeroRateHours ? `; ${expected.zeroRateHours} h was NPT caused by ${vendorName.get(vendorId) ?? "the vendor"}, at zero rate` : "";
      add({
        kind: "ddr",
        severity: "error",
        date,
        vendorId,
        lineIds: ticket.filter((l) => over.includes(l.rateItem!)).map((l) => l.id),
        message: `Billed ${over.map(what).join(" and ")}; the DDR shows ${ddr}${zero}.`,
      });
    }
  }

  return issues.sort((a, b) => a.date.localeCompare(b.date) || (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1));
}
