import { ContractsManager } from "@/components/costs/ContractsManager";
import { CostLinesView } from "@/components/costs/CostLinesView";
import { FillFromDdrs } from "@/components/costs/FillFromDdrs";
import { StatementImport } from "@/components/costs/StatementImport";
import { demoWell } from "@/lib/drilling/demoWell";
import { Playground } from "../playground";
import { DEMO_WELL_ID, demoContracts, demoLines, demoVendors } from "./demoCosts";

/** The cost screens on invented vendors. Saving needs a signed-in user, so tests stop before it. */
export default function CostsPlayground() {
  const { sections, reports, activities, nptEvents } = demoWell();
  return (
    <Playground title="Cost lines, contracts and statement import">
      <div className="space-y-10">
        <section data-testid="lines">
          <CostLinesView
            wellId={DEMO_WELL_ID}
            lines={demoLines}
            vendors={demoVendors}
            contracts={demoContracts}
            sections={sections}
            fxRateUsdNgn={1500}
            canEdit
          />
        </section>
        <section data-testid="contracts">
          <ContractsManager wellId={DEMO_WELL_ID} vendors={demoVendors} contracts={demoContracts} canEdit />
        </section>
        <section data-testid="fill">
          <FillFromDdrs
            wellId={DEMO_WELL_ID}
            reports={reports}
            activities={activities}
            events={nptEvents}
            contracts={demoContracts}
            vendors={demoVendors}
            existing={demoLines}
            canEdit
          />
        </section>
        <section data-testid="import">
          <StatementImport wellId={DEMO_WELL_ID} vendors={demoVendors} contracts={demoContracts} tickets={{ [demoVendors[0].id]: ["ATL-0412"] }} />
        </section>
      </div>
    </Playground>
  );
}
