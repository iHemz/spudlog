import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CostsNav } from "@/components/costs/CostsNav";
import { StatementImport } from "@/components/costs/StatementImport";
import { canWriteCosts } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { listVendors, loadContracts, loadCostLines } from "@/lib/wells/costs";
import { loadWell } from "@/lib/wells/queries";
import { FormSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Import a vendor statement" };

export default function ImportStatementPage({ params }: PageProps<"/wells/[id]/costs/import">) {
  return (
    <Suspense fallback={<FormSkeleton label="Loading…" title tabs sections={1} fields={3} />}>
      <ImportStatement params={params} />
    </Suspense>
  );
}

async function ImportStatement({ params }: Pick<PageProps<"/wells/[id]/costs/import">, "params">) {
  const member = await requireMember();
  const { id } = await params;
  const [well, vendors, contracts, lines] = await Promise.all([loadWell(id), listVendors(), loadContracts(id), loadCostLines(id)]);
  if (!well) notFound();
  const tickets: Record<string, string[]> = {};
  for (const l of lines) if (l.vendorId && l.ticketRef) (tickets[l.vendorId] ??= []).push(l.ticketRef);

  return (
    <>
      <CostsNav wellId={id} wellName={well.well.name} current="/import" />
      <h1 className="mb-1 text-2xl font-semibold">Import a vendor statement</h1>
      <p className="mb-4 text-sm text-slate-500">
        Each charge becomes a cost line, checked against the vendor&apos;s contract: dates, rates and quantity × rate.
      </p>
      {canWriteCosts(member.role) ? (
        <StatementImport wellId={id} vendors={vendors} contracts={contracts} tickets={tickets} />
      ) : (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">Viewers can read costs but not import them.</p>
      )}
    </>
  );
}
