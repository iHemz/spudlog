import type { Metadata } from "next";
import { CostReportView } from "@/components/costs/CostReportView";
import { demoCostInputs } from "@/lib/costs/demoInputs";
import { costReport } from "@/lib/costs/report";

export const metadata: Metadata = { title: "Demo cost report" };

export default function DemoCostReportPage() {
  const input = demoCostInputs();
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6">
      {/* Shown on paper too: a printed or saved PDF must still say it's demo data. */}
      <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 print:border print:border-amber-300">
        Demo data: a fictional land well with invented vendors and amounts.
      </p>
      <CostReportView
        well={input.well.well}
        sections={input.well.sections}
        vendors={input.vendors}
        companyName="Demo Drilling Co."
        report={costReport(input)}
        asOf={input.well.reports.at(-1)?.reportDate ?? null}
        fxRateUsdNgn={input.afe.fxRateUsdNgn}
        backHref="/demo/costs"
        exportHref="/api/v1/demo/costs/export"
      />
    </main>
  );
}
