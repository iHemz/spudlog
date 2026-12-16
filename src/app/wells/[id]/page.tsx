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
        <p className="mb-4 rounded-lg border border-blue-100 bg-blue-50 px-3.5 py-2.5 text-sm text-blue-900">
          No daily reports yet. The chart shows the plan; actual depth appears as reports come in.
        </p>
      )}
      <WellDashboard
        data={data}
        reportHref={(date) => `/wells/${id}/reports/${date}`}
      />
    </>
  );
}
