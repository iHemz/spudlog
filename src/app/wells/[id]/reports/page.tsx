import { canWriteDrilling } from "@/lib/auth/roles";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireMember } from "@/lib/auth/session";
import { dailySummaries } from "@/lib/drilling/history";
import { formatDate, formatFt, formatHours, formatNumber } from "@/lib/format";
import { loadWell } from "@/lib/wells/queries";
import { TableSkeleton } from "@/components/app/Skeletons";
import { EmptyState } from "@/components/app/EmptyState";

export const metadata: Metadata = { title: "Reports" };

/** Every daily report for a well, newest first, with the day's numbers. */
export default function ReportsPage({ params }: PageProps<"/wells/[id]/reports">) {
  return (
    <Suspense fallback={<TableSkeleton label="Loading reports…" title rows={8} cols={6} />}>
      <Reports params={params} />
    </Suspense>
  );
}

async function Reports({ params }: Pick<PageProps<"/wells/[id]/reports">, "params">) {
  const member = await requireMember();
  const { id } = await params;
  const data = await loadWell(id);
  if (!data) notFound();
  const days = dailySummaries(data.well, data.reports, data.activities, data.nptEvents).reverse();
  const canWrite = canWriteDrilling(member.role);

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href={`/wells/${id}`} className="text-slate-500 underline">{data.well.name}</Link>
      </p>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Daily reports</h1>
        <div className="flex gap-2">
          <a
            href={`/api/v1/wells/${id}/export`}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50"
          >
            Download Excel
          </a>
          {canWrite && (
            <Link href={`/wells/${id}/import`} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50">
              Import CSV
            </Link>
          )}
          {canWrite && (
            <Link href={`/wells/${id}/report`} className="rounded-md bg-orange-600 px-3 py-2 text-sm font-medium text-white hover:bg-orange-700">
              + New daily report
            </Link>
          )}
        </div>
      </div>

      {days.length === 0 ? (
        <EmptyState
          icon="report"
          title="No daily reports yet"
          action={canWrite ? { href: `/wells/${id}/report`, label: "Write today’s report" } : undefined}
          secondary={canWrite ? { href: `/wells/${id}/import`, label: "Import earlier days from CSV" } : undefined}
        >
          Each day&apos;s report appears here with its depth, footage, ROP and NPT.
        </EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                {["Date", "Day", "Depth", "Footage", "Drilling", "ROP (ft/h)", "NPT", "Hours", ""].map((h) => (
                  <th key={h} className="whitespace-nowrap px-3 py-2 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {days.map((d) => (
                <tr key={d.report.id} className="border-t border-slate-100">
                  <td className="whitespace-nowrap px-3 py-2">
                    <Link href={`/wells/${id}/reports/${d.report.reportDate}`} className="text-orange-700 underline">
                      {formatDate(d.report.reportDate)}
                    </Link>
                  </td>
                  <td className="px-3 py-2">{d.day}</td>
                  <td className="whitespace-nowrap px-3 py-2">{formatFt(d.report.depth0600Ft)}</td>
                  <td className="whitespace-nowrap px-3 py-2">{formatFt(d.footageFt)}</td>
                  <td className="whitespace-nowrap px-3 py-2">{formatHours(d.drillingHours)}</td>
                  <td className="px-3 py-2">{d.ropFtHr === null ? "—" : formatNumber(d.ropFtHr)}</td>
                  <td className={`whitespace-nowrap px-3 py-2 ${d.nptHours > 0 ? "text-red-700" : ""}`}>{formatHours(d.nptHours)}</td>
                  <td className="whitespace-nowrap px-3 py-2">
                    {d.hoursOk ? "24 h" : <span className="text-amber-800">{formatHours(d.loggedHours)} ⚠</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {canWrite && (
                      <Link href={`/wells/${id}/report?date=${d.report.reportDate}`} className="text-slate-500 underline">
                        Edit
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
