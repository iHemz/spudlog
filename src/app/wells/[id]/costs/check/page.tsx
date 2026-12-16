import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CostsNav } from "@/components/costs/CostsNav";
import { TicketCheckView } from "@/components/costs/TicketCheckView";
import { canWriteCosts } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { ticketCheck } from "@/lib/costs/ticketCheck";
import { formatMoney } from "@/lib/format";
import { listVendors, loadContracts, loadCostLines } from "@/lib/wells/costs";
import { loadWell } from "@/lib/wells/queries";
import { TableSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Ticket check" };

export default function TicketCheckPage({ params }: PageProps<"/wells/[id]/costs/check">) {
  return (
    <Suspense fallback={<TableSkeleton label="Checking tickets…" title tabs rows={6} />}>
      <TicketCheck params={params} />
    </Suspense>
  );
}

async function TicketCheck({ params }: Pick<PageProps<"/wells/[id]/costs/check">, "params">) {
  const member = await requireMember();
  const { id } = await params;
  const [well, lines, contracts, vendors] = await Promise.all([loadWell(id), loadCostLines(id), loadContracts(id), listVendors()]);
  if (!well) notFound();
  const issues = ticketCheck({ lines, contracts, vendors, reports: well.reports, activities: well.activities, events: well.nptEvents, money: formatMoney });
  return (
    <>
      <CostsNav wellId={id} wellName={well.well.name} current="/check" />
      <h1 className="mb-1 text-2xl font-semibold">Ticket check</h1>
      <p className="mb-4 text-sm text-slate-500">
        Each vendor charge against its contract&apos;s rates and dates, and day and standby charges against the daily reports.
      </p>
      <TicketCheckView wellId={id} issues={issues} lines={lines} vendors={vendors} canEdit={canWriteCosts(member.role)} />
    </>
  );
}
