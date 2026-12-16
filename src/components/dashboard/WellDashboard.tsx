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
import type { HoleSection, WellData } from "@/lib/drilling/types";
import {
  formatDate,
  formatFt,
  formatHours,
  formatInches,
  formatNumber,
  formatPercent,
  planStatus,
} from "@/lib/format";
import { PlanVsActualChart } from "./PlanVsActualChart";
import { EmptyState } from "@/components/app/EmptyState";

/**
 * The well dashboard. Everything on it is computed from the DDR rows.
 * `reportHref` makes each report date a link to that report; the public demo omits it.
 */
export function WellDashboard({
  data,
  reportHref,
  actions,
  notice,
}: {
  data: WellData;
  reportHref?: (reportDate: string) => string;
  /** Links shown beside the well name; under it on phones, so the name comes first. */
  actions?: ReactNode;
  /** A callout under the header, such as "no reports yet". */
  notice?: ReactNode;
}) {
  const { well, sections, plan, reports, activities, nptEvents } = data;
  const la = lookahead(well, plan, reports);
  const npt = nptSummary(nptEvents, activities, reports.length);
  const rop = ropBySection(sections, reports, activities);
  const chartRows = planVsActual(well, plan, reports);
  const status = planStatus(la.daysBehindPlan);
  const depthShare = well.plannedTdFt > 0 ? la.currentDepthFt / well.plannedTdFt : 0;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[28px] font-bold leading-tight tracking-tight">{well.name}</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-orange-800">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-orange-600" />
              {well.status}
            </span>
          </div>
          <p className="text-sm text-slate-500">
            {well.field} · {well.rig} · spudded {formatDate(well.spudDate)}
          </p>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
      {notice}

      <section className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4" aria-label="Summary">
        <Stat label="Depth at 06:00" value={formatFt(la.currentDepthFt)} meter={depthShare}>
          {formatPercent(depthShare)} of {formatFt(well.plannedTdFt)} planned TD
        </Stat>
        <Stat
          label="Day"
          value={`${la.daysElapsed} of ${la.plannedTotalDays}`}
          badge={{ text: status.text === "on plan" ? "on plan" : `${status.text} plan`, tone: status.behind ? "bad" : "good" }}
        />
        <Stat
          label="Projected finish"
          value={formatDate(la.projectedFinishDate)}
          badge={la.basis === "actual" ? { text: `plan: ${formatDate(la.plannedFinishDate)}`, tone: "neutral" } : undefined}
        >
          {la.basis === "actual" ? "from actual progress so far" : "from the plan (too few reports yet)"}
        </Stat>
        <Stat label="NPT" value={formatHours(npt.totalHours)} meter={npt.nptRate} meterTone="bad">
          {formatPercent(npt.nptRate)} of rig time
        </Stat>
      </section>

      <Card title="Planned vs actual depth" subtitle="Depth at 06:00 on each report day">
        <PlanVsActualChart rows={chartRows} />
        <TableFallback summary="Show as table">
          <SimpleTable
            head={["Day", "Plan (ft)", "Actual (ft)"]}
            numeric={[false, true, true]}
            bleed={false}
            rows={chartRows.map((r) => [
              r.day,
              r.plannedFt === null ? "—" : formatNumber(r.plannedFt),
              r.actualFt === null ? "—" : formatNumber(r.actualFt),
            ])}
          />
        </TableFallback>
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        <Card title="NPT by vendor" aside={formatHours(npt.totalHours)}>
          <Breakdown rows={npt.byVendor} />
        </Card>
        <Card title="NPT by category" aside={formatHours(npt.totalHours)}>
          <Breakdown rows={npt.byCategory} capitalise />
        </Card>
      </div>

      <Card title="Hole sections" subtitle="Progress along the planned well and rate of penetration">
        <SectionStrip sections={sections} depthFt={la.currentDepthFt} tdFt={well.plannedTdFt} />
        <SimpleTable
          head={["Section", "Footage", "Drilling hours", "ROP (ft/h)"]}
          numeric={[false, true, true, true]}
          rows={rop.map((r) => {
            const s = sections.find((x) => x.id === r.key)!;
            return [
              <>
                <span className="font-medium">{formatInches(s.sizeIn)}</span>
                <span className="block whitespace-nowrap text-xs text-slate-500">
                  {formatNumber(s.plannedStartFt)}–{formatNumber(s.plannedEndFt)} ft
                </span>
              </>,
              formatFt(r.footageFt),
              formatHours(r.drillingHours),
              r.ropFtHr === null ? <span className="font-sans text-slate-500">not drilled yet</span> : formatNumber(r.ropFtHr),
            ];
          })}
        />
      </Card>

      <Card title="Daily reports" aside={`${reports.length} report${reports.length === 1 ? "" : "s"}`}>
        <SimpleTable
          head={["Date", "Depth", "Footage", "Mud (ppg)", "Remarks"]}
          numeric={[false, true, true, true, false]}
          rows={sortReports(reports)
            .reverse()
            .map((r) => [
              reportHref ? (
                <Link href={reportHref(r.reportDate)} className="whitespace-nowrap font-medium text-orange-700 hover:underline">
                  {formatDate(r.reportDate)}
                </Link>
              ) : (
                <span className="whitespace-nowrap">{formatDate(r.reportDate)}</span>
              ),
              formatFt(r.depth0600Ft),
              formatFt(r.footageFt),
              r.mudWeightPpg ?? "—",
              <span key="remarks" className="text-slate-600">{r.remarks || "—"}</span>,
            ])}
        />
      </Card>
    </div>
  );
}

type Tone = "good" | "bad" | "neutral";
const BADGE: Record<Tone, string> = {
  good: "bg-emerald-50 text-emerald-800",
  bad: "bg-red-50 text-red-800",
  neutral: "bg-slate-100 text-slate-600",
};

function Stat({
  label,
  value,
  meter,
  meterTone = "accent",
  badge,
  children,
}: {
  label: string;
  value: string;
  meter?: number;
  meterTone?: "accent" | "bad";
  badge?: { text: string; tone: Tone };
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4 md:p-5">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="font-mono text-lg font-semibold sm:text-xl md:text-2xl">{value}</p>
      {meter !== undefined && (
        <div className="h-1.5 rounded-full bg-slate-100" aria-hidden="true">
          <div
            className={`h-1.5 rounded-full ${meterTone === "bad" ? "bg-red-700" : "bg-orange-600"}`}
            style={{ width: `${Math.min(100, Math.max(0, meter * 100))}%` }}
          />
        </div>
      )}
      {badge && (
        <span className={`self-start rounded-md px-2 py-0.5 text-xs font-semibold ${BADGE[badge.tone]}`}>{badge.text}</span>
      )}
      {children && <p className="text-xs text-slate-500 md:text-[13px]">{children}</p>}
    </div>
  );
}

function Card({
  title,
  subtitle,
  aside,
  children,
}: {
  title: string;
  subtitle?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 md:p-5">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          {subtitle && <p className="text-[13px] text-slate-500">{subtitle}</p>}
        </div>
        {aside && <span className="font-mono text-[13px] text-slate-500">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function TableFallback({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="inline-flex min-h-9 cursor-pointer items-center font-medium text-orange-700">{summary}</summary>
      <div className="mt-2 max-h-64 overflow-auto">{children}</div>
    </details>
  );
}

/** The planned sections end to end, drilled part filled. Plain HTML, so it prints. */
function SectionStrip({ sections, depthFt, tdFt }: { sections: HoleSection[]; depthFt: number; tdFt: number }) {
  if (sections.length === 0 || tdFt <= 0) return null;
  const ordered = [...sections].sort((a, b) => a.plannedStartFt - b.plannedStartFt);
  return (
    <div className="mb-5">
      <div
        className="flex h-7 overflow-hidden rounded-md bg-slate-100"
        role="img"
        aria-label={`${formatFt(depthFt)} drilled of ${formatFt(tdFt)} planned`}
      >
        {ordered.map((s) => {
          const length = s.plannedEndFt - s.plannedStartFt;
          const drilled = Math.min(length, Math.max(0, depthFt - s.plannedStartFt));
          const done = drilled >= length;
          const active = drilled > 0 && !done;
          return (
            <div key={s.id} className="relative border-r border-white last:border-r-0" style={{ width: `${(length / tdFt) * 100}%` }}>
              <div
                className={`absolute inset-y-0 left-0 ${done ? "bg-slate-600" : "bg-orange-600"}`}
                style={{ width: `${(drilled / length) * 100}%` }}
              />
              {active && <div className="absolute inset-y-0 right-0 bg-orange-100" style={{ left: `${(drilled / length) * 100}%` }} />}
              <span
                className={`relative flex h-full items-center justify-center text-[11px] font-semibold ${
                  done || drilled / length >= 0.5 ? "text-white" : active ? "text-orange-900" : "text-slate-500"
                }`}
              >
                {formatInches(s.sizeIn)}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-xs text-slate-500">
        <span>0 ft</span>
        <span>{formatFt(tdFt)}</span>
      </div>
    </div>
  );
}

/** Horizontal bars as plain HTML: readable on any phone, prints, no JS. */
function Breakdown({ rows, capitalise }: { rows: NptBreakdownRow[]; capitalise?: boolean }) {
  if (rows.length === 0)
    return (
      <EmptyState icon="check" title="No NPT logged" compact>
        Lost time appears here by vendor and cause.
      </EmptyState>
    );
  return (
    <ul className="space-y-3.5">
      {rows.map((r) => (
        <li key={r.key} className="text-sm">
          <div className="flex justify-between gap-3">
            <span className={capitalise ? "capitalize" : undefined}>{r.key}</span>
            <span className="whitespace-nowrap font-mono text-[13px] text-slate-600">
              {formatHours(r.hours)} · {formatPercent(r.share)}
            </span>
          </div>
          <div className="mt-1.5 h-2 rounded-full bg-slate-100">
            <div className="h-2 rounded-full bg-red-700" style={{ width: `${r.share * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function SimpleTable({
  head,
  rows,
  numeric = [],
  bleed = true,
}: {
  head: string[];
  rows: ReactNode[][];
  numeric?: boolean[];
  /** Run the table to the card's edges. */
  bleed?: boolean;
}) {
  const align = (j: number) => (numeric[j] ? "text-right font-mono" : "text-left");
  return (
    <div className={bleed ? "-mx-4 overflow-x-auto md:-mx-5" : "overflow-x-auto"}>
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
          <tr>
            {head.map((h, j) => (
              <th
                key={h}
                scope="col"
                className={`whitespace-nowrap border-y border-slate-200 px-4 py-2.5 font-semibold first:pl-4 md:px-5 ${numeric[j] ? "text-right" : "text-left"}`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, i) => (
            <tr key={i} className="border-b border-slate-100 last:border-b-0 hover:bg-orange-50/40">
              {cells.map((c, j) => (
                <td key={j} className={`px-4 py-3 align-top md:px-5 ${align(j)}`}>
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
