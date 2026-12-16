import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CostLinesView } from "@/components/costs/CostLinesView";
import { CostsNav } from "@/components/costs/CostsNav";
import { canWriteCosts } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { listVendors, loadAfe, loadContracts, loadCostLines } from "@/lib/wells/costs";
import { loadWell } from "@/lib/wells/queries";
import { TableSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Cost lines" };

export default function CostLinesPage({ params }: PageProps<"/wells/[id]/costs/lines">) {
  return (
    <Suspense fallback={<TableSkeleton label="Loading costs…" title tabs rows={8} cols={6} />}>
      <CostLines params={params} />
    </Suspense>
  );
}

async function CostLines({ params }: Pick<PageProps<"/wells/[id]/costs/lines">, "params">) {
  const member = await requireMember();
  const { id } = await params;
  const [well, afe, vendors, contracts, lines] = await Promise.all([loadWell(id), loadAfe(id), listVendors(), loadContracts(id), loadCostLines(id)]);
  if (!well) notFound();
  return (
    <>
      <CostsNav wellId={id} wellName={well.well.name} current="/lines" />
      <h1 className="mb-4 text-2xl font-semibold">Cost lines</h1>
      <CostLinesView
        wellId={id}
        lines={lines}
        vendors={vendors}
        contracts={contracts}
        sections={well.sections}
        fxRateUsdNgn={afe.fxRateUsdNgn}
        canEdit={canWriteCosts(member.role)}
      />
    </>
  );
}
