import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CostDashboardView } from "@/components/costs/CostDashboardView";
import { CostsNav } from "@/components/costs/CostsNav";
import { canWriteCosts } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { costDashboard } from "@/lib/costs/dashboard";
import { ticketCheck } from "@/lib/costs/ticketCheck";
import { formatMoney } from "@/lib/format";
import { listVendors, loadAfe, loadContracts, loadCostLines } from "@/lib/wells/costs";
import { loadWell } from "@/lib/wells/queries";

export const metadata: Metadata = { title: "Costs" };

export default function CostsPage({ params }: PageProps<"/wells/[id]/costs">) {
  return (
    <Suspense fallback={<p className="text-sm text-slate-500">Loading costs…</p>}>
      <Costs params={params} />
    </Suspense>
  );
}

async function Costs({ params }: Pick<PageProps<"/wells/[id]/costs">, "params">) {
  const member = await requireMember();
  const { id } = await params;
  const [well, afe, lines, contracts, vendors] = await Promise.all([loadWell(id), loadAfe(id), loadCostLines(id), loadContracts(id), listVendors()]);
  if (!well) notFound();
  const canEdit = canWriteCosts(member.role);
  const dashboard = costDashboard(afe.lines, lines, afe.fxRateUsdNgn, afe.overrunWarnPct);
  const issues = ticketCheck({ lines, contracts, vendors, reports: well.reports, activities: well.activities, events: well.nptEvents, money: formatMoney });

  return (
    <>
      <CostsNav wellId={id} wellName={well.well.name} current="" />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Costs</h1>
        {canEdit && (
          <Link
            href={`/wells/${id}/costs/afe`}
            className={
              afe.lines.length
                ? "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50"
                : "rounded-md bg-orange-600 px-3 py-2 text-sm font-medium text-white hover:bg-orange-700"
            }
          >
            {afe.lines.length ? "Edit AFE" : "Set up the AFE"}
          </Link>
        )}
      </div>

      {afe.lines.length === 0 && lines.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="font-medium">No AFE yet</p>
          <p className="mt-1 text-sm text-slate-500">
            {canEdit
              ? "Enter the approved budget, or paste it from Excel. Costs are tracked against it."
              : "The approved budget will appear here once it's entered."}
          </p>
        </div>
      ) : (
        <CostDashboardView
          wellId={id}
          dashboard={dashboard}
          sections={well.sections}
          fxRateUsdNgn={afe.fxRateUsdNgn}
          warnPct={afe.overrunWarnPct}
          ticketIssues={{
            errors: issues.filter((i) => i.severity === "error").length,
            warnings: issues.filter((i) => i.severity === "warning").length,
          }}
        />
      )}
    </>
  );
}
