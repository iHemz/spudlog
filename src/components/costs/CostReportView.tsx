import Link from "next/link";
import type { ReactNode } from "react";
import { BUCKET_LABELS } from "@/lib/costs/afe";
import { monthLabel } from "@/lib/costs/cashPlan";
import type { Vendor } from "@/lib/costs/contracts";
import type { CostReport } from "@/lib/costs/report";
import type { HoleSection, Well } from "@/lib/drilling/types";
import {
  formatDate,
  formatInches,
  formatMoney,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import { PrintButton } from "../reports/PrintButton";

const FLAG = {
  ok: "On budget",
  warning: "Near budget",
  over: "Over budget",
  unbudgeted: "No budget",
} as const;

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-xs uppercase text-slate-500">{label}</p>
      <p className="font-semibold">{children}</p>
    </div>
  );
}

const th = "py-1 pr-3 font-medium";
const td = "whitespace-nowrap py-1 pr-3";

/** The well's cost report, laid out to read on screen and print on A4. Tables only, so it prints the same everywhere. */
export function CostReportView(props: {
  well: Well;
  sections: HoleSection[];
  vendors: Vendor[];
  companyName: string;
  report: CostReport;
  asOf: string | null;
  fxRateUsdNgn: number | null;
  backHref: string;
  exportHref?: string;
}) {
  const { dashboard: d, cash, issues } = props.report;
  const vendorName = new Map(props.vendors.map((v) => [v.id, v.name]));
  const problems = issues.filter((i) => i.severity === "error");
  const section = (id: string | null) => {
    const s = id ? props.sections.find((x) => x.id === id) : undefined;
    return s ? `${formatInches(s.sizeIn)} section` : "No section";
  };

  return (
    <article className="mx-auto max-w-4xl text-sm print:max-w-none print:text-xs">
      <nav className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href={props.backHref} className="text-slate-500 underline">
          Back to costs
        </Link>
        <div className="flex gap-2">
          {props.exportHref && (
            <a
              href={props.exportHref}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 font-medium hover:bg-slate-50"
            >
              Download Excel
            </a>
          )}
          <PrintButton />
        </div>
      </nav>

      <header className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-slate-900 pb-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-orange-600 print:text-slate-900">
            Cost report · {props.companyName}
          </p>
          <h1 className="text-2xl font-semibold">{props.well.name}</h1>
          <p className="text-slate-600">
            {[props.well.field, props.well.rig].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold">
            {props.asOf ? `To ${formatDate(props.asOf)}` : "No reports yet"}
          </p>
          <p className="text-slate-600">
            Naira
            {props.fxRateUsdNgn
              ? `, USD at ₦${formatNumber(props.fxRateUsdNgn)}`
              : ""}
          </p>
        </div>
      </header>

      <section
        className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4"
        aria-label="Summary"
      >
        <Item label="AFE">{formatMoney(d.budget)}</Item>
        <Item label="Spent">
          {formatMoney(d.spent)}
          {d.used !== null && (
            <span className="font-normal text-slate-600">
              {" "}
              ({formatPercent(d.used)})
            </span>
          )}
        </Item>
        <Item label="Invoiced / paid">
          {formatMoney(d.invoiced)} / {formatMoney(d.paid)}
        </Item>
        <Item label="Remaining">{formatMoney(d.remaining)}</Item>
        <Item label="Forecast to finish">
          {formatMoney(cash.forecastTotal)}
        </Item>
        <Item label="Projected finish">
          {props.report.projectedFinishDate
            ? formatDate(props.report.projectedFinishDate)
            : "—"}
        </Item>
        <Item label="Estimated final cost">
          {formatMoney(cash.estimatedFinalCost)}
        </Item>
        <Item label="Against the AFE">
          {cash.variance === null
            ? "—"
            : `${formatMoney(Math.abs(cash.variance))} ${cash.variance > 0 ? "over" : "under"}`}
        </Item>
      </section>

      <h2 className="mt-6 border-b border-slate-300 pb-1 font-semibold">
        Spend by bucket
      </h2>
      <div className="relative mt-1 overflow-x-auto print:overflow-visible">
        <table className="w-full text-left">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className={th}>Bucket</th>
              <th className={`${th} text-right`}>Budget</th>
              <th className={`${th} text-right`}>Spent</th>
              <th className={`${th} text-right`}>Used</th>
              <th className={`${th} text-right`}>Remaining</th>
              <th className={th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {d.byBucket.map((b) => (
              <tr
                key={b.bucket}
                className={`border-t border-slate-100 ${b.flag === "over" || b.flag === "unbudgeted" ? "font-medium text-red-800 print:text-slate-900" : ""}`}
              >
                <td className={td}>{BUCKET_LABELS[b.bucket]}</td>
                <td className={`${td} text-right`}>{formatMoney(b.budget)}</td>
                <td className={`${td} text-right`}>{formatMoney(b.spent)}</td>
                <td className={`${td} text-right`}>
                  {b.used === null ? "—" : formatPercent(b.used)}
                </td>
                <td className={`${td} text-right`}>
                  {formatMoney(b.remaining)}
                </td>
                <td className={td}>{FLAG[b.flag]}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-slate-300 font-semibold">
              <td className={td}>Total</td>
              <td className={`${td} text-right`}>{formatMoney(d.budget)}</td>
              <td className={`${td} text-right`}>{formatMoney(d.spent)}</td>
              <td className={`${td} text-right`}>
                {d.used === null ? "—" : formatPercent(d.used)}
              </td>
              <td className={`${td} text-right`}>{formatMoney(d.remaining)}</td>
              <td />
            </tr>
          </tbody>
        </table>
      </div>

      {d.bySection.length > 0 && (
        <>
          <h2 className="mt-6 border-b border-slate-300 pb-1 font-semibold">
            Spend by hole section{" "}
            <span className="font-normal text-slate-500">
              ({d.sectionBuckets.map((b) => BUCKET_LABELS[b]).join(", ")})
            </span>
          </h2>
          <div className="relative mt-1 overflow-x-auto print:overflow-visible">
            <table className="w-full text-left">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className={th}>Section</th>
                  <th className={`${th} text-right`}>Budget</th>
                  <th className={`${th} text-right`}>Spent</th>
                  <th className={`${th} text-right`}>Used</th>
                </tr>
              </thead>
              <tbody>
                {d.bySection.map((s) => (
                  <tr
                    key={s.sectionId ?? "well"}
                    className="border-t border-slate-100"
                  >
                    <td className={td}>{section(s.sectionId)}</td>
                    <td className={`${td} text-right`}>
                      {formatMoney(s.budget)}
                    </td>
                    <td className={`${td} text-right`}>
                      {formatMoney(s.spent)}
                    </td>
                    <td className={`${td} text-right`}>
                      {s.budget > 0 ? formatPercent(s.spent / s.budget) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {cash.months.length > 0 && (
        <>
          <h2 className="mt-6 border-b border-slate-300 pb-1 font-semibold">
            Cash plan
          </h2>
          <div className="relative mt-1 overflow-x-auto print:overflow-visible">
            <table className="w-full text-left">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className={th}>Month</th>
                  <th className={`${th} text-right`}>Paid</th>
                  <th className={`${th} text-right`}>Invoiced</th>
                  <th className={`${th} text-right`}>Committed</th>
                  <th className={`${th} text-right`}>Forecast</th>
                  <th className={`${th} text-right`}>Total</th>
                </tr>
              </thead>
              <tbody>
                {cash.months.map((m) => (
                  <tr key={m.month} className="border-t border-slate-100">
                    <td className={td}>{monthLabel(m.month)}</td>
                    <td className={`${td} text-right`}>
                      {formatMoney(m.paid)}
                    </td>
                    <td className={`${td} text-right`}>
                      {formatMoney(m.invoiced)}
                    </td>
                    <td className={`${td} text-right`}>
                      {formatMoney(m.committed)}
                    </td>
                    <td className={`${td} text-right`}>
                      {formatMoney(m.forecast)}
                    </td>
                    <td className={`${td} text-right font-semibold`}>
                      {formatMoney(m.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Unpaid costs fall due 30 days after the cost; the forecast runs
            day-rate contracts to the projected finish.
          </p>
        </>
      )}

      <h2 className="mt-6 border-b border-slate-300 pb-1 font-semibold">
        Ticket check
      </h2>
      {problems.length === 0 ? (
        <p className="mt-1">
          Every vendor charge matches its contract and the daily reports.
        </p>
      ) : (
        <ul className="mt-1 space-y-1">
          {problems.map((i, n) => (
            <li key={n}>
              <span className="font-medium">
                {formatDate(i.date)}
                {i.vendorId && `, ${vendorName.get(i.vendorId) ?? ""}`}:
              </span>{" "}
              {i.message}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
