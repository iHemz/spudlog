/**
 * A well's costs as an Excel workbook: summary, spend by bucket, cost lines,
 * contracts, cash plan and ticket check. Numbers come from costReport, the
 * same as the screens.
 */
import * as XLSX from "xlsx";
import { BUCKET_LABELS } from "@/lib/costs/afe";
import { monthLabel } from "@/lib/costs/cashPlan";
import { rateItems } from "@/lib/costs/contracts";
import { STATUS_LABELS } from "@/lib/costs/costLines";
import { costReport, type CostInputs } from "@/lib/costs/report";
import { formatInches } from "@/lib/format";

type Cell = string | number | null;
const sheet = (rows: Cell[][], widths: number[]) => {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = widths.map((wch) => ({ wch }));
  return ws;
};
const SOURCE = { manual: "Entered", ddr: "From DDR", import: "Imported" } as const;
const FLAG = { ok: "On budget", warning: "Near budget", over: "Over budget", unbudgeted: "No budget" } as const;

export function costWorkbook(input: CostInputs, companyName: string): XLSX.WorkBook {
  const { well, afe, vendors, contracts, lines } = input;
  const r = costReport(input);
  const d = r.dashboard;
  const vendorName = new Map(vendors.map((v) => [v.id, v.name]));
  const section = (id: string | null) => {
    const s = id ? well.sections.find((x) => x.id === id) : undefined;
    return s ? `${formatInches(s.sizeIn)} section` : "Whole well";
  };
  const wb = XLSX.utils.book_new();
  const add = (name: string, rows: Cell[][], widths: number[]) => XLSX.utils.book_append_sheet(wb, sheet(rows, widths), name);

  add(
    "Summary",
    [
      ["Company", companyName],
      ["Well", well.well.name],
      ["Amounts in", "NGN"],
      ["Exchange rate (NGN per USD)", afe.fxRateUsdNgn],
      ["Warning level (%)", afe.overrunWarnPct],
      [],
      ["AFE", d.budget],
      ["Spent", d.spent],
      ["Invoiced (incl. paid)", d.invoiced],
      ["Paid", d.paid],
      ["Remaining", d.remaining],
      ["Forecast to finish", r.cash.forecastTotal],
      ["Projected finish", r.projectedFinishDate],
      ["Estimated final cost", r.cash.estimatedFinalCost],
      ["Estimated final cost less AFE", r.cash.variance],
      ["Ticket check problems", r.issues.filter((i) => i.severity === "error").length],
    ],
    [32, 22],
  );
  add(
    "By bucket",
    [
      ["Bucket", "Budget (NGN)", "Spent (NGN)", "Invoiced (NGN)", "Paid (NGN)", "Remaining (NGN)", "Used (%)", "Status"],
      ...d.byBucket.map((b) => [
        BUCKET_LABELS[b.bucket],
        b.budget,
        b.spent,
        b.invoiced,
        b.paid,
        b.remaining,
        b.used === null ? null : Math.round(b.used * 1000) / 10,
        FLAG[b.flag],
      ]),
      ["Total", d.budget, d.spent, d.invoiced, d.paid, d.remaining, d.used === null ? null : Math.round(d.used * 1000) / 10, null],
    ],
    [24, 16, 16, 16, 16, 16, 9, 13],
  );
  add(
    "Cost lines",
    [
      ["Date", "Vendor", "Bucket", "Section", "Description", "Charge", "Quantity", "Rate", "Amount", "Currency", "Status", "Ticket", "Source"],
      ...[...lines]
        .sort((a, b) => a.costDate.localeCompare(b.costDate))
        .map((l) => [
          l.costDate,
          l.vendorId ? (vendorName.get(l.vendorId) ?? "") : "",
          BUCKET_LABELS[l.bucket],
          section(l.sectionId),
          l.description,
          l.rateItem ?? "",
          l.quantity,
          l.rate,
          l.amount,
          l.currency,
          STATUS_LABELS[l.status],
          l.ticketRef,
          SOURCE[l.source],
        ]),
    ],
    [11, 22, 20, 15, 34, 11, 11, 13, 15, 8, 10, 12, 10],
  );
  add(
    "Contracts",
    [
      ["Vendor", "Bucket", "Description", "Currency", "Rates", "Contract value", "Start", "End"],
      ...contracts.map((c) => [
        vendorName.get(c.vendorId) ?? "",
        BUCKET_LABELS[c.bucket],
        c.description,
        c.currency,
        rateItems(c)
          .map((it) => `${it.label}: ${it.rate}`)
          .join("; "),
        c.contractValue,
        c.startDate,
        c.endDate,
      ]),
    ],
    [22, 20, 32, 9, 44, 15, 11, 11],
  );
  add(
    "Cash plan",
    [
      ["Month", "Paid (NGN)", "Invoiced (NGN)", "Committed (NGN)", "Forecast (NGN)", "Total (NGN)", "To date (NGN)"],
      ...r.cash.months.map((m) => [monthLabel(m.month), m.paid, m.invoiced, m.committed, m.forecast, m.total, m.cumulative]),
    ],
    [11, 16, 16, 16, 16, 16, 16],
  );
  add(
    "Ticket check",
    [
      ["Date", "Vendor", "Severity", "Problem"],
      ...r.issues.map((i) => [i.date, i.vendorId ? (vendorName.get(i.vendorId) ?? "") : "", i.severity === "error" ? "Problem" : "Warning", i.message]),
    ],
    [11, 22, 10, 90],
  );
  return wb;
}

export function costExportFileName(wellName: string, today: string): string {
  const safe = wellName.replace(/[^\w .-]+/g, "").trim() || "well";
  return `${safe} costs ${today}.xlsx`;
}
