import Link from "next/link";
import type { ReactNode } from "react";
import { dailySummaries } from "@/lib/drilling/history";
import type { WellData } from "@/lib/drilling/types";
import { formatDate, formatFt, formatHours, formatInches, formatNumber } from "@/lib/format";
import { PrintButton } from "./PrintButton";

const clockOrder = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (h * 60 + m - 360 + 1440) % 1440;
};

/**
 * One daily drilling report, laid out to read on screen and to print on A4.
 * `base` is where this well's report pages live (e.g. /wells/{id}/reports or
 * /demo/reports); `editHref` is omitted for viewers and the demo.
 * Returns null when the well has no report on that date.
 */
export function DailyReportView({
  data,
  date,
  companyName,
  base,
  editHref,
}: {
  data: WellData;
  date: string;
  companyName: string;
  base: string;
  editHref?: string;
}) {
  const days = dailySummaries(data.well, data.reports, data.activities, data.nptEvents);
  const index = days.findIndex((d) => d.report.reportDate === date);
  if (index < 0) return null;
  const d = days[index];
  const r = d.report;
  const { well } = data;
  const section = data.sections.find((s) => s.id === r.sectionId);
  const lines = data.activities
    .filter((a) => a.reportId === r.id)
    .sort((a, b) => clockOrder(a.fromTime) - clockOrder(b.fromTime));
  const npt = data.nptEvents.filter((e) => e.reportId === r.id);
  const prev = days[index - 1]?.report.reportDate;
  const next = days[index + 1]?.report.reportDate;

  return (
    <article className="mx-auto max-w-4xl text-sm print:max-w-none print:text-xs">
      <nav className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex gap-3">
          <Link href={base} className="text-slate-500 underline">All reports</Link>
          {prev && <Link href={`${base}/${prev}`} className="text-slate-500 underline">← {formatDate(prev)}</Link>}
          {next && <Link href={`${base}/${next}`} className="text-slate-500 underline">{formatDate(next)} →</Link>}
        </div>
        <div className="flex gap-2">
          {editHref && (
            <Link href={editHref} className="rounded-md border border-slate-300 bg-white px-3 py-2 font-medium hover:bg-slate-50">
              Edit
            </Link>
          )}
          <PrintButton />
        </div>
      </nav>

      <header className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-slate-900 pb-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-orange-600 print:text-slate-900">
            Daily drilling report · {companyName}
          </p>
          <h1 className="text-2xl font-semibold">{well.name}</h1>
          <p className="text-slate-600">{[well.field, well.rig].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold">{formatDate(r.reportDate)}</p>
          <p className="text-slate-600">
            Day {d.day} · report {index + 1} · 06:00 to 06:00
          </p>
        </div>
      </header>

      <section className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-4" aria-label="Summary">
        <Item label="Depth at 06:00">{formatFt(r.depth0600Ft)}</Item>
        <Item label="Footage">{formatFt(d.footageFt)}</Item>
        <Item label="Drilling hours">{formatHours(d.drillingHours)}</Item>
        <Item label="ROP">{d.ropFtHr === null ? "—" : `${formatNumber(d.ropFtHr)} ft/h`}</Item>
        <Item label="NPT today">{formatHours(d.nptHours)}</Item>
        <Item label="NPT since spud">{formatHours(d.cumulativeNptHours)}</Item>
        <Item label="Hole section">
          {section ? `${formatInches(section.sizeIn)}${section.casingSizeIn ? `, casing ${formatInches(section.casingSizeIn)}` : ""}` : "—"}
        </Item>
        <Item label="Planned TD">{formatFt(well.plannedTdFt)}</Item>
        <Item label="Mud weight">{r.mudWeightPpg === null ? "—" : `${formatNumber(r.mudWeightPpg)} ppg`}</Item>
        <Item label="Losses">{r.lossesBbl === null ? "—" : `${formatNumber(r.lossesBbl)} bbl`}</Item>
        <div className="col-span-2">
          <Item label="Bit / BHA">{r.bitBha || "—"}</Item>
        </div>
      </section>

      <h2 className="mt-6 border-b border-slate-300 pb-1 font-semibold">Activities</h2>
      <table className="mt-1 w-full text-left">
        <thead className="text-xs uppercase text-slate-500">
          <tr>
            <th className="py-1 pr-3 font-medium">From</th>
            <th className="py-1 pr-3 font-medium">To</th>
            <th className="py-1 pr-3 font-medium">Hours</th>
            <th className="py-1 pr-3 font-medium">Code</th>
            <th className="py-1 font-medium">Description</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {lines.map((a) => (
            <tr key={a.id} className={`border-t border-slate-100 align-top ${a.code === "npt" ? "font-medium text-red-800 print:text-slate-900" : ""}`}>
              <td className="py-1 pr-3">{a.fromTime}</td>
              <td className="py-1 pr-3">{a.toTime}</td>
              <td className="py-1 pr-3">{formatNumber(a.hours)}</td>
              <td className="py-1 pr-3">{a.code === "npt" ? "NPT" : a.code}</td>
              <td className="py-1">{a.description || "—"}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-slate-300 font-semibold">
            <td className="py-1 pr-3" colSpan={2}>Total</td>
            <td className="py-1 pr-3">{formatNumber(d.loggedHours)}</td>
            <td colSpan={2} className={d.hoursOk ? "" : "text-amber-800"}>{d.hoursOk ? "" : "does not add up to 24 h"}</td>
          </tr>
        </tfoot>
      </table>

      {npt.length > 0 && (
        <>
          <h2 className="mt-6 border-b border-slate-300 pb-1 font-semibold">Non-productive time</h2>
          <table className="mt-1 w-full text-left">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                <th className="py-1 pr-3 font-medium">Time</th>
                <th className="py-1 pr-3 font-medium">Hours</th>
                <th className="py-1 pr-3 font-medium">Cause</th>
                <th className="py-1 pr-3 font-medium">Vendor</th>
                <th className="py-1 font-medium">Description</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {npt.map((e) => (
                <tr key={e.id} className="border-t border-slate-100 align-top">
                  <td className="whitespace-nowrap py-1 pr-3">{e.startAt.slice(11, 16)}–{e.endAt.slice(11, 16)}</td>
                  <td className="py-1 pr-3">{formatNumber(e.hours)}</td>
                  <td className="py-1 pr-3">{e.category}</td>
                  <td className="py-1 pr-3">{e.vendor ?? "—"}</td>
                  <td className="py-1">{e.description || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <h2 className="mt-6 border-b border-slate-300 pb-1 font-semibold">Remarks</h2>
      <p className="mt-1 whitespace-pre-wrap">{r.remarks || "—"}</p>

      <p className="mt-8 hidden text-xs text-slate-500 print:block">
        Printed from Spudlog. Footage, ROP and NPT totals are computed from the reported depths and lines.
      </p>
    </article>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="py-1">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="font-medium tabular-nums">{children}</p>
    </div>
  );
}
