import { AfeForm } from "@/components/costs/AfeForm";
import { demoWell } from "@/lib/drilling/demoWell";
import { Playground } from "../playground";

/** The AFE form on the demo well's sections. Saving needs a signed-in user, so tests stop before it. */
export default function AfePlayground() {
  const { well, sections } = demoWell();
  return (
    <Playground title="AFE setup on the demo well">
      <AfeForm wellId={well.id} sections={sections} initial={{ lines: [], fxRateUsdNgn: null, overrunWarnPct: 90 }} />
    </Playground>
  );
}
