import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CashPlanView } from "@/components/costs/CashPlanView";
import { CostsNav } from "@/components/costs/CostsNav";
import { requireMember } from "@/lib/auth/session";
import { costReport } from "@/lib/costs/report";
import { listVendors, loadAfe, loadContracts, loadCostLines } from "@/lib/wells/costs";
import { loadWell } from "@/lib/wells/queries";
import { TableSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Cash plan" };

export default function CashPlanPage({ params }: PageProps<"/wells/[id]/costs/cash">) {
  return (
    <Suspense fallback={<TableSkeleton label="Loading the cash plan…" title tabs stats={4} rows={6} />}>
      <Cash params={params} />
    </Suspense>
  );
}

async function Cash({ params }: Pick<PageProps<"/wells/[id]/costs/cash">, "params">) {
  await requireMember();
  const { id } = await params;
  const [well, afe, vendors, contracts, lines] = await Promise.all([loadWell(id), loadAfe(id), listVendors(), loadContracts(id), loadCostLines(id)]);
  if (!well) notFound();
  const report = costReport({ well, afe, vendors, contracts, lines });
  return (
    <>
      <CostsNav wellId={id} wellName={well.well.name} current="/cash" />
      <h1 className="mb-4 text-2xl font-semibold">Cash plan</h1>
      <CashPlanView plan={report.cash} afeTotal={report.dashboard.budget} projectedFinishDate={report.projectedFinishDate} />
    </>
  );
}
