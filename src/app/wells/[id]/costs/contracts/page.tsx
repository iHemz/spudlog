import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ContractsManager } from "@/components/costs/ContractsManager";
import { CostsNav } from "@/components/costs/CostsNav";
import { canWriteCosts } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { listVendors, loadContracts } from "@/lib/wells/costs";
import { loadWell } from "@/lib/wells/queries";
import { TableSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Contracts" };

export default function ContractsPage({ params }: PageProps<"/wells/[id]/costs/contracts">) {
  return (
    <Suspense fallback={<TableSkeleton label="Loading contracts…" title tabs rows={5} />}>
      <Contracts params={params} />
    </Suspense>
  );
}

async function Contracts({ params }: Pick<PageProps<"/wells/[id]/costs/contracts">, "params">) {
  const member = await requireMember();
  const { id } = await params;
  const [well, vendors, contracts] = await Promise.all([loadWell(id), listVendors(), loadContracts(id)]);
  if (!well) notFound();
  return (
    <>
      <CostsNav wellId={id} wellName={well.well.name} current="/contracts" />
      <h1 className="mb-1 text-2xl font-semibold">Contracts</h1>
      <p className="mb-4 text-sm text-slate-500">Each vendor&apos;s rates on this well: day, standby and unit rates.</p>
      <ContractsManager wellId={id} vendors={vendors} contracts={contracts} canEdit={canWriteCosts(member.role)} />
    </>
  );
}
