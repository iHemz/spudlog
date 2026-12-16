import { canWriteDrilling } from "@/lib/auth/roles";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DailyReportView } from "@/components/reports/DailyReportView";
import { requireMember } from "@/lib/auth/session";
import { loadWell } from "@/lib/wells/queries";
import { TableSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Daily report" };

export default function DailyReportPage({ params }: PageProps<"/wells/[id]/reports/[date]">) {
  return (
    <Suspense fallback={<TableSkeleton label="Loading report…" title stats={4} rows={8} />}>
      <DailyReport params={params} />
    </Suspense>
  );
}

async function DailyReport({ params }: Pick<PageProps<"/wells/[id]/reports/[date]">, "params">) {
  const member = await requireMember();
  const { id, date } = await params;
  const data = await loadWell(id);
  if (!data) notFound();
  const view = DailyReportView({
    data,
    date,
    companyName: member.company.name,
    base: `/wells/${id}/reports`,
    editHref: !canWriteDrilling(member.role) ? undefined : `/wells/${id}/report?date=${date}`,
  });
  if (!view) notFound();
  return view;
}
