import { NeedsView } from "@/components/tubulars/NeedsView";
import { demoTubulars } from "@/lib/tubulars/demoTubulars";
import { stockLevels } from "@/lib/tubulars/stock";
import { Playground } from "../../playground";

/** Needs and shortages on the demo company. Saving needs a signed-in user, so tests stop before it. */
export default function NeedsPlayground() {
  const d = demoTubulars();
  return (
    <Playground title="pipe needs and shortages">
      <NeedsView
        items={d.items}
        wells={d.wells}
        sections={d.sections}
        needs={d.needs}
        locations={d.locations}
        levels={stockLevels(d.movements)}
        movements={d.movements}
        canEdit
      />
    </Playground>
  );
}
