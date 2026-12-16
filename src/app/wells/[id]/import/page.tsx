import { canWriteDrilling } from "@/lib/auth/roles";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ReportImport } from "@/components/reports/ReportImport";
import { requireMember } from "@/lib/auth/session";
import { loadWell } from "@/lib/wells/queries";
import { FormSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Import reports" };

/** Bring a well's earlier daily reports in from a CSV file or Excel. */
export default function ImportPage({ params }: PageProps<"/wells/[id]/import">) {
  return (
    <div className="mx-auto max-w-4xl">
      <Suspense fallback={<FormSkeleton label="Loading…" title sections={1} fields={3} />}>
        <Import params={params} />
      </Suspense>
    </div>
  );
}

async function Import({ params }: Pick<PageProps<"/wells/[id]/import">, "params">) {
  const member = await requireMember();
  const { id } = await params;
  const data = await loadWell(id);
  if (!data) notFound();

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href={`/wells/${id}/reports`} className="text-slate-500 underline">{data.well.name} reports</Link>
      </p>
      <h1 className="mb-4 text-2xl font-semibold">Import daily reports</h1>
      {!canWriteDrilling(member.role) ? (
        <p className="text-sm text-slate-600">Viewers can&apos;t import reports.</p>
      ) : (
        <ReportImport userId={member.userId} well={data.well} reports={data.reports} sections={data.sections} />
      )}
    </>
  );
}
