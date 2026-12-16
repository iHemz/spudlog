import Link from "next/link";
import type { ReactNode } from "react";
import { BUCKET_LABELS } from "@/lib/costs/afe";
import type { BucketFlag, CostDashboard } from "@/lib/costs/dashboard";
import type { HoleSection } from "@/lib/drilling/types";
import { formatDate, formatInches, formatMoney, formatNumber, formatPercent } from "@/lib/format";
import { SpendChart } from "./SpendChart";

const FLAG: Record<BucketFlag, { text: string; badge: string; bar: string }> = {
  ok: { text: "On budget", badge: "bg-emerald-50 text-emerald-800", bar: "bg-emerald-600" },
  warning: { text: "Near budget", badge: "bg-amber-50 text-amber-900", bar: "bg-amber-500" },
  over: { text: "Over budget", badge: "bg-red-50 text-red-800", bar: "bg-red-700" },
  unbudgeted: { text: "No budget", badge: "bg-red-50 text-red-800", bar: "bg-red-700" },
};

/** The used share carries the status colour too: on phones the status column is hidden. */
const USED_TEXT: Record<BucketFlag, string> = {
  ok: "",
  warning: "font-semibold text-amber-800",
  over: "font-semibold text-red-700",
  unbudgeted: "font-semibold text-red-700",
};

const card = "rounded-xl border border-slate-200 bg-white";
const th = "border-y border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500";
const td = "px-4 py-3";
const money = "whitespace-nowrap text-right font-mono";

function Stat({ label, value, note }: { label: string; value: string; note?: ReactNode }) {
  return (
    <div className={`${card} flex flex-col gap-1.5 p-4 md:p-5`}>
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="font-mono text-lg font-semibold sm:text-xl">{value}</p>
      {note && <p className="text-[13px] text-slate-500">{note}</p>}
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
  const usd = d.unconvertedUsd.budget + d.unconvertedUsd.spent > 0;
  const burn = d.used ?? 0;
  const burnTone = burn > 1 ? "bg-red-700" : burn * 100 >= props.warnPct ? "bg-amber-500" : "bg-orange-600";

  return (
    <div className="space-y-5">
      {(flagged.length > 0 || props.ticketIssues.errors > 0 || usd) && (
        <section aria-label="Flags" className={`${card} overflow-hidden`}>
          <h2 className="flex items-center gap-2 border-b border-slate-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900 md:px-5">
            <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path d="M12 4l9 16H3z" strokeLinejoin="round" />
              <path d="M12 10v4M12 17v.5" strokeLinecap="round" />
            </svg>
            Needs attention
          </h2>
          <ul className="divide-y divide-slate-100 text-sm">
            {flagged.map((b) => (
              <li key={b.bucket} className="flex items-start gap-3 px-4 py-3 md:px-5">
                <span aria-hidden="true" className={`mt-1.5 size-2 flex-none rounded-full ${FLAG[b.flag].bar}`} />
                <p>
                  <span className="font-semibold">{BUCKET_LABELS[b.bucket]}</span>:{" "}
                  {b.flag === "unbudgeted"
                    ? `${formatMoney(b.spent)} spent with no budget on the AFE.`
                    : b.flag === "over"
                      ? `${formatMoney(-b.remaining)} over budget (${used(b.used)}).`
                      : `${used(b.used)} of budget spent, past the ${formatNumber(props.warnPct)}% warning level.`}
                </p>
              </li>
            ))}
            {props.ticketIssues.errors > 0 && (
              <li className="flex items-start gap-3 px-4 py-3 md:px-5">
                <span aria-hidden="true" className="mt-1.5 size-2 flex-none rounded-full bg-red-700" />
                <p>
                  <Link href={props.checkHref ?? `/wells/${props.wellId}/costs/check`} className="font-semibold text-orange-700 hover:underline">
                    Ticket check: {props.ticketIssues.errors} {props.ticketIssues.errors === 1 ? "problem" : "problems"}
                  </Link>{" "}
                  to resolve with vendors.
                </p>
              </li>
            )}
            {usd && (
              <li className="flex items-start gap-3 px-4 py-3 md:px-5">
                <span aria-hidden="true" className="mt-1.5 size-2 flex-none rounded-full bg-amber-500" />
                <p>
                  USD amounts are left out ({formatMoney(d.unconvertedUsd.budget, "USD")} budget, {formatMoney(d.unconvertedUsd.spent, "USD")} spent):
                  enter the exchange rate on the AFE.
                </p>
              </li>
            )}
          </ul>
        </section>
      )}

      <section aria-label="Cost summary" className="grid gap-3 md:gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className={`${card} flex flex-col justify-between gap-4 p-5`}>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Spent</p>
            <p className="mt-1 break-all font-mono text-2xl font-semibold md:text-3xl">{formatMoney(d.spent)}</p>
          </div>
          <div>
            <div className="relative h-3 rounded-full bg-slate-100" aria-hidden="true">
              <div className={`h-3 rounded-full ${burnTone}`} style={{ width: `${Math.min(100, burn * 100)}%` }} />
              <span
                className="absolute -top-1 h-5 w-0.5 rounded bg-slate-500"
                style={{ left: `${Math.min(100, props.warnPct)}%` }}
                title={`Warning at ${formatNumber(props.warnPct)}%`}
              />
            </div>
            <p className="mt-2 flex flex-wrap justify-between gap-2 text-[13px] text-slate-500">
              <span>
                <span className="font-semibold text-slate-700">{d.used === null ? "No AFE total yet" : `${used(d.used)} of the AFE`}</span>{" "}
                · warn at {formatNumber(props.warnPct)}%
              </span>
              <span>
                AFE <span className="font-mono font-semibold text-slate-700">{formatMoney(d.budget)}</span>
              </span>
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 md:gap-4 sm:grid-cols-4 lg:grid-cols-2">
          <Stat label="Remaining" value={formatMoney(d.remaining)} />
          <Stat label="Invoiced" value={formatMoney(d.invoiced)} note="incl. paid" />
          <Stat label="Paid" value={formatMoney(d.paid)} />
          <Stat
            label="Exchange rate"
            value={props.fxRateUsdNgn ? `₦${formatNumber(props.fxRateUsdNgn)}` : "—"}
            note="per $1"
          />
        </div>
      </section>

      <section className={`${card} overflow-hidden`}>
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="px-4 py-4 text-left text-base font-semibold md:px-5">Spend by bucket</caption>
            <thead className="text-left">
              <tr>
                <th scope="col" className={th}>Bucket</th>
                <th scope="col" className={`${th} hidden text-right sm:table-cell`}>Budget</th>
                <th scope="col" className={`${th} text-right`}>Spent</th>
                <th scope="col" className={th}>Used</th>
                <th scope="col" className={`${th} hidden text-right sm:table-cell`}>Remaining</th>
                <th scope="col" className={`${th} hidden sm:table-cell`}>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {d.byBucket.map((b) => (
                <tr key={b.bucket} className="hover:bg-orange-50/40">
                  <td className={`${td} whitespace-nowrap font-medium`}>{BUCKET_LABELS[b.bucket]}</td>
                  <td className={`${td} ${money} hidden sm:table-cell`}>{formatMoney(b.budget)}</td>
                  <td className={`${td} ${money}`}>{formatMoney(b.spent)}</td>
                  <td className={td}>
                    <div className="flex items-center gap-2.5">
                      <div className="hidden h-2 w-20 overflow-hidden rounded-full bg-slate-100 sm:block" aria-hidden>
                        <div className={`h-full rounded-full ${FLAG[b.flag].bar}`} style={{ width: `${Math.min(100, (b.used ?? 1) * 100)}%` }} />
                      </div>
                      <span className={`whitespace-nowrap font-mono ${USED_TEXT[b.flag]}`}>{used(b.used)}</span>
                    </div>
                  </td>
                  <td className={`${td} ${money} hidden sm:table-cell ${b.remaining < 0 ? "text-red-700" : ""}`}>{formatMoney(b.remaining)}</td>
                  <td className={`${td} hidden sm:table-cell`}>
                    <span className={`whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${FLAG[b.flag].badge}`}>{FLAG[b.flag].text}</span>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-semibold">
              <tr>
                <td className={td}>Total</td>
                <td className={`${td} ${money} hidden sm:table-cell`}>{formatMoney(d.budget)}</td>
                <td className={`${td} ${money}`}>{formatMoney(d.spent)}</td>
                <td className={`${td} font-mono`}>{used(d.used)}</td>
                <td className={`${td} ${money} hidden sm:table-cell`}>{formatMoney(d.remaining)}</td>
                <td className="hidden sm:table-cell" />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {d.byDay.length > 0 && (
          <section className={`${card} p-4 md:p-5`}>
            <h2 className="text-base font-semibold">Spend to date</h2>
            <p className="mb-2 text-[13px] text-slate-500">Cumulative spend against the AFE total</p>
            <SpendChart days={d.byDay} afeTotal={d.budget} />
            <details className="mt-2 text-sm">
              <summary className="inline-flex min-h-9 cursor-pointer items-center font-medium text-orange-700">The numbers, by day</summary>
              <div className="relative mt-2 max-h-72 overflow-auto">
                <table className="w-full">
                  <thead className="text-left text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th scope="col" className="py-2 pr-3 font-semibold">Date</th>
                      <th scope="col" className="py-2 pr-3 text-right font-semibold">Spent that day</th>
                      <th scope="col" className="py-2 text-right font-semibold">Spent to date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {d.byDay.map((day) => (
                      <tr key={day.date}>
                        <td className="whitespace-nowrap py-1.5 pr-3">{formatDate(day.date)}</td>
                        <td className="whitespace-nowrap py-1.5 pr-3 text-right font-mono">{formatMoney(day.spent)}</td>
                        <td className="whitespace-nowrap py-1.5 text-right font-mono">{formatMoney(day.cumulative)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </section>
        )}

        {d.bySection.length > 0 && (
          <section className={`${card} self-start overflow-hidden`}>
            <div className="relative overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="px-4 py-4 text-left md:px-5">
                  <span className="block text-base font-semibold">Spend by hole section</span>
                  <span className="block text-[13px] font-normal text-slate-500">
                    {d.sectionBuckets.map((b) => BUCKET_LABELS[b]).join(", ")}: the buckets the AFE splits by section
                  </span>
                </caption>
                <thead className="text-left">
                  <tr>
                    <th scope="col" className={th}>Section</th>
                    <th scope="col" className={`${th} text-right`}>Budget</th>
                    <th scope="col" className={`${th} text-right`}>Spent</th>
                    <th scope="col" className={`${th} text-right`}>Used</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {d.bySection.map((s) => (
                    <tr key={s.sectionId ?? "well"}>
                      <td className={`${td} whitespace-nowrap font-medium`}>{sectionName(s.sectionId)}</td>
                      <td className={`${td} ${money}`}>{formatMoney(s.budget)}</td>
                      <td className={`${td} ${money}`}>{formatMoney(s.spent)}</td>
                      <td className={`${td} ${money} ${s.spent > s.budget ? "font-semibold text-red-700" : ""}`}>
                        {s.budget > 0 ? formatPercent(s.spent / s.budget) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
