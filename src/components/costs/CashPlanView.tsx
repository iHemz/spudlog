import { monthLabel, PAYMENT_TERMS_DAYS, type CashPlan } from "@/lib/costs/cashPlan";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { CashChart } from "./CashChart";

function Card({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "good" | "bad" }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold sm:text-2xl ${tone === "bad" ? "text-red-700" : tone === "good" ? "text-green-700" : ""}`}>{value}</p>
      {note && <p className="text-sm text-slate-500">{note}</p>}
    </div>
  );
}

/** Estimated final cost and cash out by month. Charts ship with their table. */
export function CashPlanView({ plan, afeTotal, projectedFinishDate }: { plan: CashPlan; afeTotal: number; projectedFinishDate: string | null }) {
  const v = plan.variance;
  return (
    <div className="space-y-6">
      <section aria-label="Final cost" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card label="Spent" value={formatMoney(plan.spent)} />
        <Card
          label="Forecast to finish"
          value={formatMoney(plan.forecastTotal)}
          note={projectedFinishDate && plan.forecastDays ? `${plan.forecastDays} ${plan.forecastDays === 1 ? "day" : "days"} to ${formatDate(projectedFinishDate)}` : "No days left to forecast"}
        />
        <Card label="Estimated final cost" value={formatMoney(plan.estimatedFinalCost)} note={afeTotal ? `AFE ${formatMoney(afeTotal)}` : "No AFE yet"} />
        <Card
          label="Against the AFE"
          value={v === null ? "—" : `${formatMoney(Math.abs(v))} ${v > 0 ? "over" : "under"}`}
          tone={v === null ? undefined : v > 0 ? "bad" : "good"}
          note={v === null ? undefined : `${formatNumber((plan.estimatedFinalCost / afeTotal) * 100)}% of the AFE`}
        />
      </section>
      {plan.unconverted && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">USD costs and rates are left out: enter the exchange rate on the AFE.</p>
      )}

      {plan.months.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="font-semibold">Cash out by month</h2>
          <CashChart months={plan.months} />
          <div className="relative mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="py-1 pr-3 font-medium">Month</th>
                  <th className="py-1 pr-3 text-right font-medium">Paid</th>
                  <th className="py-1 pr-3 text-right font-medium">Invoiced</th>
                  <th className="py-1 pr-3 text-right font-medium">Committed</th>
                  <th className="py-1 pr-3 text-right font-medium">Forecast</th>
                  <th className="py-1 pr-3 text-right font-medium">Total</th>
                  <th className="py-1 text-right font-medium">To date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {plan.months.map((m) => (
                  <tr key={m.month}>
                    <td className="whitespace-nowrap py-1 pr-3">{monthLabel(m.month)}</td>
                    <td className="whitespace-nowrap py-1 pr-3 text-right">{formatMoney(m.paid)}</td>
                    <td className="whitespace-nowrap py-1 pr-3 text-right">{formatMoney(m.invoiced)}</td>
                    <td className="whitespace-nowrap py-1 pr-3 text-right">{formatMoney(m.committed)}</td>
                    <td className="whitespace-nowrap py-1 pr-3 text-right">{formatMoney(m.forecast)}</td>
                    <td className="whitespace-nowrap py-1 pr-3 text-right font-medium">{formatMoney(m.total)}</td>
                    <td className="whitespace-nowrap py-1 text-right">{formatMoney(m.cumulative)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
        <h2 className="mb-1 font-semibold text-slate-900">How this is worked out</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Paid costs count in the month of the cost. Invoiced and committed costs fall due {PAYMENT_TERMS_DAYS} days after it.</li>
          <li>
            The forecast runs each day-rate contract (rig, directional) at its day rate from the day after the last report to the projected
            finish date, which comes from the lookahead.
          </li>
          <li>Other future costs, such as casing or cement jobs, count once they&apos;re entered as committed cost lines.</li>
        </ul>
      </section>
    </div>
  );
}
