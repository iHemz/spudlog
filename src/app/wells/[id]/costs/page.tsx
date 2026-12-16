import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CostDashboardView } from "@/components/costs/CostDashboardView";
import { CostsNav } from "@/components/costs/CostsNav";
import { canWriteCosts } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { costReport } from "@/lib/costs/report";
import {
  listVendors,
  loadAfe,
  loadContracts,
  loadCostLines,
} from "@/lib/wells/costs";
import { loadWell } from "@/lib/wells/queries";
import { TableSkeleton } from "@/components/app/Skeletons";
import { EmptyState } from "@/components/app/EmptyState";

export const metadata: Metadata = { title: "Costs" };

export default function CostsPage({ params }: PageProps<"/wells/[id]/costs">) {
  return (
    <Suspense
      fallback={<TableSkeleton label="Loading costs…" title tabs stats={4} rows={5} />}
    >
      <Costs params={params} />
    </Suspense>
  );
}

async function Costs({
  params,
}: Pick<PageProps<"/wells/[id]/costs">, "params">) {
  const member = await requireMember();
  const { id } = await params;
  const [well, afe, lines, contracts, vendors] = await Promise.all([
    loadWell(id),
    loadAfe(id),
    loadCostLines(id),
    loadContracts(id),
    listVendors(),
  ]);
  if (!well) notFound();
  const canEdit = canWriteCosts(member.role);
  const { dashboard, issues } = costReport({
    well,
    afe,
    vendors,
    contracts,
    lines,
  });

  return (
    <>
      <CostsNav wellId={id} wellName={well.well.name} current="" />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Costs</h1>
        <div className="flex flex-wrap gap-2">
          {(afe.lines.length > 0 || lines.length > 0) && (
            <>
              <Link
                href={`/wells/${id}/costs/report`}
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50"
              >
                Cost report
              </Link>
              <a
                href={`/api/v1/wells/${id}/costs/export`}
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50"
              >
                Excel
              </a>
            </>
          )}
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
      </div>

      {afe.lines.length === 0 && lines.length === 0 ? (
        <EmptyState
          icon="cost"
          title="No AFE yet"
          action={canEdit ? { href: `/wells/${id}/costs/afe`, label: "Enter the AFE" } : undefined}
        >
          {canEdit
            ? "Enter the approved budget, or paste it from Excel. Every cost is then tracked against it."
            : "The approved budget will appear here once it's entered."}
        </EmptyState>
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
