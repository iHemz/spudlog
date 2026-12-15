import { CostDashboardView } from "@/components/costs/CostDashboardView";
import { TicketCheckView } from "@/components/costs/TicketCheckView";
import type { AfeLine } from "@/lib/costs/afe";
import type { CostLine } from "@/lib/costs/costLines";
import { costDashboard } from "@/lib/costs/dashboard";
import { ticketCheck } from "@/lib/costs/ticketCheck";
import { demoWell } from "@/lib/drilling/demoWell";
import { formatMoney } from "@/lib/format";
import { DEMO_WELL_ID, demoContracts, demoLines, demoVendors } from "../costs/demoCosts";
import { Playground } from "../playground";

const afe: AfeLine[] = [
  { bucket: "rig", sectionId: null, budgetAmount: 300_000, currency: "USD" },
  { bucket: "mud", sectionId: null, budgetAmount: 2_500_000, currency: "NGN" },
  { bucket: "cement", sectionId: null, budgetAmount: 10_000_000, currency: "NGN" },
];
const atlas = (id: string, over: Partial<CostLine>): CostLine => ({
  ...demoLines[0],
  id: `00000000-0000-4000-8000-0000000000${id}`,
  ...over,
});
/** demoLines plus charges that trip each kind of ticket check. */
const lines: CostLine[] = [
  ...demoLines, // 1 Dec Atlas day $18,000 (matches the DDR); 2 Dec mud ₦2.4m (96% of its budget)
  atlas("e1", { source: "ddr", reportId: "r", status: "committed", ticketRef: "", description: "Operating 24 h" }), // 1 Dec also filled: counted twice
  atlas("e2", { costDate: "2026-12-02", rate: 19000, amount: 19000, ticketRef: "ATL-0413" }), // wrong rate
  atlas("e3", { costDate: "2026-12-04", ticketRef: "ATL-0415" }), // full day billed; 4 h was Atlas's own BOP failure
  atlas("e4", { bucket: "security_community", vendorId: null, contractId: null, rateItem: null, rate: 2_000_000, amount: 2_000_000, currency: "NGN", costDate: "2026-12-05", ticketRef: "" }),
];

/** The cost dashboard and ticket check over the demo well. */
export default function CostDashboardPlayground() {
  const { sections, reports, activities, nptEvents } = demoWell();
  const issues = ticketCheck({ lines, contracts: demoContracts, vendors: demoVendors, reports, activities, events: nptEvents, money: formatMoney });
  return (
    <Playground title="Cost dashboard and ticket check">
      <div className="space-y-10">
        <section data-testid="dashboard">
          <CostDashboardView
            wellId={DEMO_WELL_ID}
            dashboard={costDashboard(afe, lines, 1500, 90)}
            sections={sections}
            fxRateUsdNgn={1500}
            warnPct={90}
            ticketIssues={{ errors: issues.filter((i) => i.severity === "error").length, warnings: issues.filter((i) => i.severity === "warning").length }}
          />
        </section>
        <section data-testid="check">
          <TicketCheckView wellId={DEMO_WELL_ID} issues={issues} lines={lines} vendors={demoVendors} canEdit />
        </section>
      </div>
    </Playground>
  );
}
