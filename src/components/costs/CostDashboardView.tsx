import Link from "next/link";
import { BUCKET_LABELS } from "@/lib/costs/afe";
import type { BucketFlag, CostDashboard } from "@/lib/costs/dashboard";
import type { HoleSection } from "@/lib/drilling/types";
import { formatDate, formatInches, formatMoney, formatNumber, formatPercent } from "@/lib/format";
import { SpendChart } from "./SpendChart";

const FLAG: Record<BucketFlag, { text: string; badge: string; bar: string }> = {
  ok: { text: "On budget", badge: "bg-green-100 text-green-800", bar: "bg-green-500" },
  warning: { text: "Near budget", badge: "bg-amber-100 text-amber-900", bar: "bg-amber-500" },
  over: { text: "Over budget", badge: "bg-red-100 text-red-800", bar: "bg-red-600" },
  unbudgeted: { text: "No budget", badge: "bg-red-100 text-red-800", bar: "bg-red-600" },
};

/** The used share carries the status colour too: on phones the status column is hidden. */
const USED_TEXT: Record<BucketFlag, string> = { ok: "", warning: "font-medium text-amber-700", over: "font-medium text-red-700", unbudgeted: "font-medium text-red-700" };

function Card({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-semibold sm:text-2xl">{value}</p>
      {note && <p className="text-sm text-slate-500">{note}</p>}
    </div>
  );
}

/** The cost overview: spend against the AFE, flags, and spend over time. Server-rendered except the chart. */
export function CostDashboardView(props: {
  wellId: string;
  dashboard: CostDashboard;
  sections: HoleSection[];
  fxRateUsdNgn: number | null;
  warnPct: number;
  ticketIssues: { errors: number; warnings: number };
  /** Where the ticket check lives; the demo has its own. */
  checkHref?: string;
}) {
  const d = props.dashboard;
  const sectionName = (sid: string | null) => {
    const s = sid ? props.sections.find((x) => x.id === sid) : undefined;
    return s ? `${formatInches(s.sizeIn)} section` : sid ? "Removed section" : "No section";
  };
  const flagged = d.byBucket.filter((b) => b.flag !== "ok");
  const used = (share: number | null) => (share === null ? "—" : formatPercent(share));

  return (
    <div className="space-y-6">
      {(flagged.length > 0 || props.ticketIssues.errors > 0 || d.unconvertedUsd.budget + d.unconvertedUsd.spent > 0) && (
        <section aria-label="Flags" className="space-y-1 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          {flagged.map((b) => (
            <p key={b.bucket}>
              <span className="font-medium">{BUCKET_LABELS[b.bucket]}</span>:{" "}
              {b.flag === "unbudgeted"
                ? `${formatMoney(b.spent)} spent with no budget on the AFE.`
                : b.flag === "over"
                  ? `${formatMoney(-b.remaining)} over budget (${used(b.used)}).`
                  : `${used(b.used)} of budget spent, past the ${formatNumber(props.warnPct)}% warning level.`}
            </p>
          ))}
          {props.ticketIssues.errors > 0 && (
            <p>
              <Link href={props.checkHref ?? `/wells/${props.wellId}/costs/check`} className="font-medium underline">
                Ticket check: {props.ticketIssues.errors} {props.ticketIssues.errors === 1 ? "problem" : "problems"}
              </Link>{" "}
              to resolve with vendors.
            </p>
          )}
          {d.unconvertedUsd.budget + d.unconvertedUsd.spent > 0 && (
            <p>
              USD amounts are left out ({formatMoney(d.unconvertedUsd.budget, "USD")} budget, {formatMoney(d.unconvertedUsd.spent, "USD")} spent): enter
              the exchange rate on the AFE.
            </p>
          )}
        </section>
      )}

      <section aria-label="Cost summary" className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Card label="AFE" value={formatMoney(d.budget)} />
        <Card label="Spent" value={formatMoney(d.spent)} note={d.used === null ? undefined : `${used(d.used)} of the AFE`} />
        <Card label="Remaining" value={formatMoney(d.remaining)} />
        <Card label="Invoiced" value={formatMoney(d.invoiced)} note="incl. paid" />
        <Card label="Paid" value={formatMoney(d.paid)} />
        <Card
          label="Exchange rate"
          value={props.fxRateUsdNgn ? `₦${formatNumber(props.fxRateUsdNgn)}` : "—"}
          note={`per $1 · warn at ${formatNumber(props.warnPct)}%`}
        />
      </section>

      <section className="relative overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <caption className="px-4 py-3 text-left font-semibold">Spend by bucket</caption>
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="px-3 py-2 font-medium">Bucket</th>
              <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">Budget</th>
              <th className="px-3 py-2 text-right font-medium">Spent</th>
              <th className="px-3 py-2 font-medium">Used</th>
              <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">Remaining</th>
              <th className="hidden px-3 py-2 font-medium sm:table-cell">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {d.byBucket.map((b) => (
              <tr key={b.bucket}>
                <td className="whitespace-nowrap px-3 py-2">{BUCKET_LABELS[b.bucket]}</td>
                <td className="hidden whitespace-nowrap px-3 py-2 text-right sm:table-cell">{formatMoney(b.budget)}</td>
                <td className="whitespace-nowrap px-3 py-2 text-right">{formatMoney(b.spent)}</td>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <div className="hidden h-2 w-16 overflow-hidden rounded bg-slate-100 sm:block" aria-hidden>
                      <div className={`h-full ${FLAG[b.flag].bar}`} style={{ width: `${Math.min(100, (b.used ?? 1) * 100)}%` }} />
                    </div>
                    <span className={`whitespace-nowrap ${USED_TEXT[b.flag]}`}>{used(b.used)}</span>
                  </div>
                </td>
                <td className={`hidden whitespace-nowrap px-3 py-2 text-right sm:table-cell ${b.remaining < 0 ? "text-red-700" : ""}`}>{formatMoney(b.remaining)}</td>
                <td className="hidden px-3 py-2 sm:table-cell">
                  <span className={`whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium ${FLAG[b.flag].badge}`}>{FLAG[b.flag].text}</span>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-slate-200 font-semibold">
            <tr>
              <td className="px-3 py-2">Total</td>
              <td className="hidden whitespace-nowrap px-3 py-2 text-right sm:table-cell">{formatMoney(d.budget)}</td>
              <td className="whitespace-nowrap px-3 py-2 text-right">{formatMoney(d.spent)}</td>
              <td className="px-3 py-2">{used(d.used)}</td>
              <td className="hidden whitespace-nowrap px-3 py-2 text-right sm:table-cell">{formatMoney(d.remaining)}</td>
              <td className="hidden sm:table-cell" />
            </tr>
          </tfoot>
        </table>
      </section>

      {d.bySection.length > 0 && (
        <section className="relative overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <caption className="px-4 py-3 text-left font-semibold">
              Spend by hole section{" "}
              <span className="font-normal text-slate-500">({d.sectionBuckets.map((b) => BUCKET_LABELS[b]).join(", ")}, the buckets the AFE splits by section)</span>
            </caption>
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="px-3 py-2 font-medium">Section</th>
                <th className="px-3 py-2 text-right font-medium">Budget</th>
                <th className="px-3 py-2 text-right font-medium">Spent</th>
                <th className="px-3 py-2 text-right font-medium">Used</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {d.bySection.map((s) => (
                <tr key={s.sectionId ?? "well"}>
                  <td className="px-3 py-2">{sectionName(s.sectionId)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">{formatMoney(s.budget)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">{formatMoney(s.spent)}</td>
                  <td className={`whitespace-nowrap px-3 py-2 text-right ${s.spent > s.budget ? "text-red-700" : ""}`}>
                    {s.budget > 0 ? formatPercent(s.spent / s.budget) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {d.byDay.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="font-semibold">Spend to date</h2>
          <SpendChart days={d.byDay} afeTotal={d.budget} />
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer text-slate-600">The numbers, by day</summary>
            <div className="relative mt-2 overflow-x-auto">
              <table className="w-full">
                <thead className="text-left text-slate-500">
                  <tr>
                    <th className="py-1 pr-3 font-medium">Date</th>
                    <th className="py-1 pr-3 text-right font-medium">Spent that day</th>
                    <th className="py-1 text-right font-medium">Spent to date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {d.byDay.map((day) => (
                    <tr key={day.date}>
                      <td className="whitespace-nowrap py-1 pr-3">{formatDate(day.date)}</td>
                      <td className="whitespace-nowrap py-1 pr-3 text-right">{formatMoney(day.spent)}</td>
                      <td className="whitespace-nowrap py-1 text-right">{formatMoney(day.cumulative)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>
      )}
    </div>
  );
}
