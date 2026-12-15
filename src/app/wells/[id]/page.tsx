import { canWriteDrilling } from "@/lib/auth/roles";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { WellDashboard } from "@/components/dashboard/WellDashboard";
import { requireMember } from "@/lib/auth/session";
import { loadWell } from "@/lib/wells/queries";

export const metadata: Metadata = { title: "Well" };

export default function WellPage({ params }: PageProps<"/wells/[id]">) {
  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/wells" className="text-slate-500 underline">Wells</Link>
      </p>
      <Suspense fallback={<p className="text-sm text-slate-500">Loading well…</p>}>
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
        <Link href={`/wells/${id}/reports`} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50">
          All reports
        </Link>
        <Link href={`/wells/${id}/costs`} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50">
          Costs
        </Link>
        <Link href={`/wells/${id}/tallies`} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50">
          Tallies
        </Link>
        {canWrite && (
          <Link href={`/wells/${id}/report`} className="rounded-md bg-orange-600 px-3 py-2 text-sm font-medium text-white hover:bg-orange-700">
            + New daily report
          </Link>
        )}
      </div>
      {data.reports.length === 0 && (
        <p className="mb-4 rounded-md bg-sky-50 px-3 py-2 text-sm text-sky-900">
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
