import { canWriteDrilling, canWriteTubulars } from "@/lib/auth/roles";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { OfflineReadiness } from "@/components/app/OfflineReadiness";
import { WarmPages } from "@/components/app/WarmPages";
import { requireMember } from "@/lib/auth/session";
import { lookahead } from "@/lib/drilling/calc";
import { formatDate, formatFt, formatNumber, planStatus } from "@/lib/format";
import { listWells, type WellListItem } from "@/lib/wells/queries";
import { CardGridSkeleton } from "@/components/app/Skeletons";
import { EmptyState } from "@/components/app/EmptyState";

export const metadata: Metadata = { title: "Wells" };

export default function WellsPage() {
  return (
    <Suspense fallback={<CardGridSkeleton label="Loading wells…" />}>
      <WellsList />
    </Suspense>
  );
}

async function WellsList() {
  const member = await requireMember();
  const wells = await listWells();
  const canWrite = canWriteDrilling(member.role);

  // With signal, save each well and its report form on the device for the rig.
  // Materials users get the tally builder too.
  const tallies = canWriteTubulars(member.role);
  const offlineUrls = wells.flatMap(({ well }) => [
    `/wells/${well.id}`,
    ...(canWrite ? [`/wells/${well.id}/report`] : []),
    ...(tallies ? [`/wells/${well.id}/tally`] : []),
  ]);

  return (
    <>
      <WarmPages urls={offlineUrls} />
      <div className="mb-5 flex items-center justify-between gap-2">
        <h1 className="text-[28px] font-bold tracking-tight">Wells</h1>
        {canWrite && (
          <Link href="/wells/new" className="inline-flex min-h-10 items-center rounded-lg bg-orange-600 px-4 text-sm font-semibold text-white hover:bg-orange-700">
            + New well
          </Link>
        )}
      </div>
      {wells.length === 0 ? (
        <EmptyState
          icon="well"
          title="No wells yet"
          action={canWrite ? { href: "/wells/new", label: "+ Create your first well" } : undefined}
          secondary={{ href: "/demo", label: "See the demo well" }}
        >
          {canWrite
            ? "Add a well and paste its depth plan from Excel. Daily reports, NPT and the planned vs actual chart build from there."
            : "Wells your team sets up will appear here."}
        </EmptyState>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {wells.map((item) => (
            <WellRow key={item.well.id} item={item} />
          ))}
        </ul>
      )}
      <OfflineReadiness urls={offlineUrls} />
    </>
  );
}

function WellRow({ item }: { item: WellListItem }) {
  const { well, plan, reports } = item;
  const la = lookahead(well, plan, reports);
  const latest = reports.map((r) => r.reportDate).sort().at(-1);
  const progress = well.plannedTdFt > 0 ? Math.min(1, la.currentDepthFt / well.plannedTdFt) : 0;

  return (
    <li>
      <Link
        href={`/wells/${well.id}`}
        className="block h-full rounded-xl border border-slate-200 bg-white p-5 transition-shadow hover:border-slate-300 hover:shadow-md"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-lg font-semibold">{well.name}</p>
            <p className="text-sm text-slate-500">
              {[well.field, well.rig, `spud ${formatDate(well.spudDate)}`].filter(Boolean).join(" · ")}
            </p>
          </div>
          <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider text-orange-800">{well.status}</span>
        </div>
        <div
          className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100"
          role="img"
          aria-label={`${formatNumber(progress * 100)}% of planned TD`}
        >
          <div className="h-full rounded-full bg-orange-600" style={{ width: `${progress * 100}%` }} />
        </div>
        <p className="mt-2 text-sm text-slate-600">
          {latest ? (
            <>
              {formatFt(la.currentDepthFt)} of {formatFt(well.plannedTdFt)} · day {la.daysElapsed} of{" "}
              {la.plannedTotalDays} ·{" "}
              <span className={planStatus(la.daysBehindPlan).behind ? "text-red-700" : "text-emerald-700"}>
                {planStatus(la.daysBehindPlan).text}
              </span>{" "}
              · last report {formatDate(latest)}
            </>
          ) : (
            <>
              No reports yet · TD {formatFt(well.plannedTdFt)} planned in {la.plannedTotalDays} days
            </>
          )}
        </p>
      </Link>
    </li>
  );
}
