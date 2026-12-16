import type { Metadata } from "next";
import Link from "next/link";
import { CashPlanView } from "@/components/costs/CashPlanView";
import { CostDashboardView } from "@/components/costs/CostDashboardView";
import { TicketCheckView } from "@/components/costs/TicketCheckView";
import { demoCostInputs } from "@/lib/costs/demoInputs";
import { costReport } from "@/lib/costs/report";

export const metadata: Metadata = { title: "Demo well costs" };

/** Public demo of the cost tracker over the demo well. Built at build time: no login, no database. */
export default function DemoCostsPage() {
  const input = demoCostInputs();
  const r = costReport(input);
  const errors = r.issues.filter((i) => i.severity === "error").length;
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6">
      <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
        Demo data: a fictional land well with invented vendors.{" "}
        <Link href="/demo" className="underline">
          Drilling dashboard
        </Link>{" "}
        ·{" "}
        <Link href="/demo/tubulars" className="underline">
          Pipe and tally
        </Link>{" "}
        ·{" "}
        <Link href="/" className="underline">
          Back to Spudlog
        </Link>
      </p>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{input.well.well.name} costs</h1>
        <div className="flex gap-2">
          <Link href="/demo/costs/report" className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50">
            Cost report
          </Link>
          <a href="/api/v1/demo/costs/export" className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50">
            Excel
          </a>
        </div>
      </div>
      <div className="space-y-10">
        <CostDashboardView
          wellId={input.well.well.id}
          dashboard={r.dashboard}
          sections={input.well.sections}
          fxRateUsdNgn={input.afe.fxRateUsdNgn}
          warnPct={input.afe.overrunWarnPct}
          ticketIssues={{ errors, warnings: r.issues.length - errors }}
          checkHref="#ticket-check"
        />
        <section aria-labelledby="cash-plan">
          <h2 id="cash-plan" className="mb-3 text-xl font-semibold">
            Cash plan
          </h2>
          <CashPlanView plan={r.cash} afeTotal={r.dashboard.budget} projectedFinishDate={r.projectedFinishDate} />
        </section>
        <section aria-labelledby="ticket-check">
          <h2 id="ticket-check" className="mb-3 text-xl font-semibold">
            Ticket check
          </h2>
          <TicketCheckView wellId={input.well.well.id} issues={r.issues} lines={input.lines} vendors={input.vendors} canEdit={false} />
        </section>
      </div>
    </main>
  );
}
