import { canWriteDrilling } from "@/lib/auth/roles";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { WellDashboard } from "@/components/dashboard/WellDashboard";
import { requireMember } from "@/lib/auth/session";
import { loadWell } from "@/lib/wells/queries";
import { DashboardSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Well" };

export default function WellPage({ params }: PageProps<"/wells/[id]">) {
  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/wells" className="text-slate-500 hover:text-slate-900">Wells</Link>
        <span aria-hidden="true" className="px-1.5 text-slate-400">/</span>
      </p>
      <Suspense fallback={<DashboardSkeleton label="Loading well…" />}>
        <Well params={params} />
      </Suspense>
    </>
  );
}

async function Well({ params }: { params: PageProps<"/wells/[id]">["params"] }) {
  const member = await requireMember();
  const { id } = await params;
  const data = await loadWell(id);
  if (!data) notFound();

  const canWrite = canWriteDrilling(member.role);
  return (
    <>
      <div className="mb-4 flex flex-wrap justify-end gap-2">
        <Link href={`/wells/${id}/reports`} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium hover:bg-slate-50">
          All reports
        </Link>
        <Link href={`/wells/${id}/costs`} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium hover:bg-slate-50">
          Costs
        </Link>
        <Link href={`/wells/${id}/tallies`} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium hover:bg-slate-50">
          Tallies
        </Link>
        {canWrite && (
          <Link href={`/wells/${id}/report`} className="inline-flex min-h-10 items-center rounded-lg bg-orange-600 px-4 text-sm font-semibold text-white hover:bg-orange-700">
            + New daily report
          </Link>
        )}
      </div>
      {data.reports.length === 0 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3.5 text-sm text-blue-900">
          <p>
            <span className="font-semibold">No daily reports yet.</span> The chart shows the plan; actual depth
            appears as reports come in.
          </p>
          {canWrite && (
            <span className="flex flex-wrap gap-2">
              <Link
                href={`/wells/${id}/report`}
                className="inline-flex min-h-10 items-center rounded-lg bg-orange-600 px-4 font-semibold text-white hover:bg-orange-700"
              >
                Write the first report
              </Link>
              <Link
                href={`/wells/${id}/import`}
                className="inline-flex min-h-10 items-center rounded-lg border border-blue-200 bg-white px-4 font-medium text-blue-900 hover:bg-blue-100"
              >
                Import earlier days
              </Link>
            </span>
          )}
        </div>
      )}
      <WellDashboard
        data={data}
        reportHref={(date) => `/wells/${id}/reports/${date}`}
      />
    </>
  );
}
