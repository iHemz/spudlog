import Link from "next/link";
import type { ReactNode } from "react";
import {
  lookahead,
  nptSummary,
  planVsActual,
  ropBySection,
  sortReports,
  type NptBreakdownRow,
} from "@/lib/drilling/calc";
import type { WellData } from "@/lib/drilling/types";
import {
  formatDate,
  formatFt,
  formatHours,
  formatInches,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import { PlanVsActualChart } from "./PlanVsActualChart";

/**
 * The well dashboard. Everything on it is computed from the DDR rows.
 * `reportHref` makes each report date a link to that report; the public demo omits it.
 */
export function WellDashboard({
  data,
  reportHref,
}: {
  data: WellData;
  reportHref?: (reportDate: string) => string;
}) {
  const { well, sections, plan, reports, activities, nptEvents } = data;
  const la = lookahead(well, plan, reports);
  const npt = nptSummary(nptEvents, activities, reports.length);
  const rop = ropBySection(sections, reports, activities);
  const chartRows = planVsActual(well, plan, reports);
  const behind = la.daysBehindPlan;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">{well.name}</h1>
          <p className="text-sm text-slate-500">
            {well.field} · {well.rig} · spudded {formatDate(well.spudDate)}
          </p>
        </div>
        <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-medium uppercase tracking-wide text-orange-800">
          {well.status}
        </span>
      </header>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Summary">
        <Stat label="Depth at 06:00" value={formatFt(la.currentDepthFt)}>
          of {formatFt(well.plannedTdFt)} planned TD
        </Stat>
        <Stat label="Day" value={`${la.daysElapsed} of ${la.plannedTotalDays}`}>
          {behind > 0
            ? `${formatNumber(behind)} days behind plan`
            : `${formatNumber(-behind)} days ahead of plan`}
        </Stat>
        <Stat label="Projected finish" value={formatDate(la.projectedFinishDate)}>
          {la.basis === "actual"
            ? `plan says ${formatDate(la.plannedFinishDate)}`
            : "from the plan (too few reports yet)"}
        </Stat>
        <Stat label="NPT" value={formatHours(npt.totalHours)}>
          {formatPercent(npt.nptRate)} of rig time
        </Stat>
      </section>

      <Card title="Planned vs actual depth">
        <PlanVsActualChart rows={chartRows} />
        <TableFallback summary="Show as table">
          <SimpleTable
            head={["Day", "Plan (ft)", "Actual (ft)"]}
            rows={chartRows.map((r) => [
              r.day,
              r.plannedFt === null ? "—" : formatNumber(r.plannedFt),
              r.actualFt === null ? "—" : formatNumber(r.actualFt),
            ])}
          />
        </TableFallback>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card title="NPT by vendor">
          <Breakdown rows={npt.byVendor} />
        </Card>
        <Card title="NPT by category">
          <Breakdown rows={npt.byCategory} capitalise />
        </Card>
      </div>

      <Card title="ROP by section">
        <SimpleTable
          head={["Section", "Footage", "Drilling hours", "ROP (ft/h)"]}
          rows={rop.map((r) => {
            const s = sections.find((x) => x.id === r.key)!;
            return [
              <>
                {formatInches(s.sizeIn)}
                <span className="block whitespace-nowrap text-xs text-slate-500">
                  {formatNumber(s.plannedStartFt)}–{formatNumber(s.plannedEndFt)} ft
                </span>
              </>,
              formatFt(r.footageFt),
              formatHours(r.drillingHours),
              r.ropFtHr === null ? "not drilled yet" : formatNumber(r.ropFtHr),
            ];
          })}
        />
      </Card>

      <Card title="Daily reports">
        <SimpleTable
          head={["Date", "Depth", "Footage", "Mud (ppg)", "Remarks"]}
          rows={sortReports(reports)
            .reverse()
            .map((r) => [
              reportHref ? (
                <Link href={reportHref(r.reportDate)} className="text-orange-700 underline">
                  {formatDate(r.reportDate)}
                </Link>
              ) : (
                formatDate(r.reportDate)
              ),
              formatFt(r.depth0600Ft),
              formatFt(r.footageFt),
              r.mudWeightPpg ?? "—",
              r.remarks || "—",
            ])}
        />
      </Card>
    </div>
  );
}

function Stat({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{children}</p>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4">
      <h2 className="mb-3 text-sm font-semibold text-slate-700">{title}</h2>
      {children}
    </section>
  );
}

function TableFallback({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-slate-500">{summary}</summary>
      <div className="mt-2 max-h-64 overflow-auto">{children}</div>
    </details>
  );
}

/** Horizontal bars as plain HTML: readable on any phone, prints, no JS. */
function Breakdown({ rows, capitalise }: { rows: NptBreakdownRow[]; capitalise?: boolean }) {
  if (rows.length === 0) return <p className="text-sm text-slate-500">No NPT logged.</p>;
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.key} className="text-sm">
          <div className="flex justify-between">
            <span className={capitalise ? "capitalize" : undefined}>{r.key}</span>
            <span className="tabular-nums text-slate-600">
              {formatHours(r.hours)} · {formatPercent(r.share)}
            </span>
          </div>
          <div className="mt-1 h-2 rounded bg-slate-100">
            <div className="h-2 rounded bg-orange-500" style={{ width: `${r.share * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function SimpleTable({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase text-slate-500">
          <tr>
            {head.map((h) => (
              <th key={h} className="whitespace-nowrap py-2 pr-4 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((cells, i) => (
            <tr key={i} className="border-t border-slate-100">
              {cells.map((c, j) => (
                <td key={j} className="py-2 pr-4 align-top">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
