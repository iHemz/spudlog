import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CostsNav } from "@/components/costs/CostsNav";
import { FillFromDdrs } from "@/components/costs/FillFromDdrs";
import { canWriteCosts } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { listVendors, loadContracts, loadCostLines } from "@/lib/wells/costs";
import { loadWell } from "@/lib/wells/queries";

export const metadata: Metadata = { title: "Fill costs from DDRs" };

export default function FillPage({ params }: PageProps<"/wells/[id]/costs/fill">) {
  return (
    <Suspense fallback={<p className="text-sm text-slate-500">Loading reports…</p>}>
      <Fill params={params} />
    </Suspense>
  );
}

async function Fill({ params }: Pick<PageProps<"/wells/[id]/costs/fill">, "params">) {
  const member = await requireMember();
  const { id } = await params;
  const [well, contracts, vendors, lines] = await Promise.all([loadWell(id), loadContracts(id), listVendors(), loadCostLines(id)]);
  if (!well) notFound();
  return (
    <>
      <CostsNav wellId={id} wellName={well.well.name} current="/fill" />
      <h1 className="mb-4 text-2xl font-semibold">Fill costs from DDRs</h1>
      <FillFromDdrs
        wellId={id}
        reports={well.reports.map(({ id: rid, reportDate, sectionId }) => ({ id: rid, reportDate, sectionId }))}
        activities={well.activities}
        events={well.nptEvents}
        contracts={contracts}
        vendors={vendors}
        existing={lines.filter((l) => l.source === "ddr")}
        canEdit={canWriteCosts(member.role)}
      />
    </>
  );
}
