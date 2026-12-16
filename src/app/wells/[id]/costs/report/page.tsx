import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CostReportView } from "@/components/costs/CostReportView";
import { requireMember } from "@/lib/auth/session";
import { costReport } from "@/lib/costs/report";
import { listVendors, loadAfe, loadContracts, loadCostLines } from "@/lib/wells/costs";
import { loadWell } from "@/lib/wells/queries";
import { TableSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Cost report" };

export default function CostReportPage({ params }: PageProps<"/wells/[id]/costs/report">) {
  return (
    <Suspense fallback={<TableSkeleton label="Loading the cost report…" title stats={4} rows={8} />}>
      <Report params={params} />
    </Suspense>
  );
}

async function Report({ params }: Pick<PageProps<"/wells/[id]/costs/report">, "params">) {
  const member = await requireMember();
  const { id } = await params;
  const [well, afe, vendors, contracts, lines] = await Promise.all([loadWell(id), loadAfe(id), listVendors(), loadContracts(id), loadCostLines(id)]);
  if (!well) notFound();
  return (
    <CostReportView
      well={well.well}
      sections={well.sections}
      vendors={vendors}
      companyName={member.company.name}
      report={costReport({ well, afe, vendors, contracts, lines })}
      asOf={well.reports.at(-1)?.reportDate ?? null}
      fxRateUsdNgn={afe.fxRateUsdNgn}
      backHref={`/wells/${id}/costs`}
      exportHref={`/api/v1/wells/${id}/costs/export`}
    />
  );
}
