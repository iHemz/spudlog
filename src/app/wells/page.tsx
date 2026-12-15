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

export const metadata: Metadata = { title: "Wells" };

export default function WellsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-slate-500">Loading wells…</p>}>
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
      <div className="mb-4 flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Wells</h1>
        {canWrite && (
          <Link href="/wells/new" className="rounded-md bg-orange-600 px-3 py-2 text-sm font-medium text-white hover:bg-orange-700">
            + New well
          </Link>
        )}
      </div>
      {wells.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="font-medium">No wells yet</p>
          <p className="mt-1 text-sm text-slate-500">
            {canWrite
              ? "Create a well and paste its plan from Excel to get started."
              : "Wells your team sets up will appear here."}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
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
      <Link href={`/wells/${well.id}`} className="block px-4 py-3 hover:bg-slate-50">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-medium">{well.name}</p>
            <p className="text-sm text-slate-500">
              {[well.field, well.rig, `spud ${formatDate(well.spudDate)}`].filter(Boolean).join(" · ")}
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs uppercase">{well.status}</span>
        </div>
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"
          role="img"
          aria-label={`${formatNumber(progress * 100)}% of planned TD`}
        >
          <div className="h-full bg-orange-500" style={{ width: `${progress * 100}%` }} />
        </div>
        <p className="mt-1 text-sm text-slate-600">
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
