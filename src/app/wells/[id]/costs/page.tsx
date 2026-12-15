import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { canWriteCosts } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { afeSummary, BUCKET_LABELS } from "@/lib/costs/afe";
import { formatInches, formatMoney, formatNumber } from "@/lib/format";
import { loadAfe } from "@/lib/wells/costs";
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
  const [well, afe] = await Promise.all([loadWell(id), loadAfe(id)]);
  if (!well) notFound();
  const summary = afeSummary(afe.lines, afe.fxRateUsdNgn);
  const canEdit = canWriteCosts(member.role);
  const section = (sid: string | null) => {
    const s = sid ? well.sections.find((x) => x.id === sid) : undefined;
    return s ? `${formatInches(s.sizeIn)} section` : "Whole well";
  };

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href={`/wells/${id}`} className="text-slate-500 underline">
          {well.well.name}
        </Link>
      </p>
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

      {afe.lines.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="font-medium">No AFE yet</p>
          <p className="mt-1 text-sm text-slate-500">
            {canEdit
              ? "Enter the approved budget, or paste it from Excel. Costs are tracked against it."
              : "The approved budget will appear here once it's entered."}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <section className="grid grid-cols-2 gap-3 md:grid-cols-3" aria-label="AFE summary">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">AFE total</p>
              <p className="mt-1 text-2xl font-semibold">{formatMoney(summary.totalNgn)}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Exchange rate</p>
              <p className="mt-1 text-2xl font-semibold">{afe.fxRateUsdNgn ? `₦${formatNumber(afe.fxRateUsdNgn)}` : "—"}</p>
              <p className="text-sm text-slate-500">per $1</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Warn at</p>
              <p className="mt-1 text-2xl font-semibold">{formatNumber(afe.overrunWarnPct)}%</p>
              <p className="text-sm text-slate-500">of a bucket&apos;s budget</p>
            </div>
          </section>

          <section className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <caption className="px-4 py-3 text-left font-semibold">Budget by bucket</caption>
              <thead className="bg-slate-50 text-left text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-medium">Bucket</th>
                  <th className="px-4 py-2 font-medium">Section</th>
                  <th className="px-4 py-2 text-right font-medium">Budget</th>
                  <th className="px-4 py-2 text-right font-medium">In naira</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.byBucket.flatMap(({ bucket, ngn }) => {
                  const rows = afe.lines.filter((l) => l.bucket === bucket);
                  return rows.map((l, i) => (
                    <tr key={`${bucket}-${l.sectionId}-${l.currency}`}>
                      <td className="px-4 py-2">{i === 0 ? BUCKET_LABELS[bucket] : ""}</td>
                      <td className="px-4 py-2 text-slate-600">{section(l.sectionId)}</td>
                      <td className="px-4 py-2 text-right">{formatMoney(l.budgetAmount, l.currency)}</td>
                      <td className="px-4 py-2 text-right">{i === rows.length - 1 ? formatMoney(ngn) : ""}</td>
                    </tr>
                  ));
                })}
              </tbody>
              <tfoot className="border-t border-slate-200 font-semibold">
                <tr>
                  <td className="px-4 py-2" colSpan={3}>
                    Total
                  </td>
                  <td className="px-4 py-2 text-right">{formatMoney(summary.totalNgn)}</td>
                </tr>
              </tfoot>
            </table>
          </section>
          <p className="text-sm text-slate-500">Committed and actual cost against each bucket come next, with the cost lines.</p>
        </div>
      )}
    </>
  );
}
