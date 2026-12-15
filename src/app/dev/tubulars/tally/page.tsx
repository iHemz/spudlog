import { OutboxStatus } from "@/components/app/OutboxStatus";
import { TallyBuilder } from "@/components/tubulars/TallyBuilder";
import { demoWell } from "@/lib/drilling/demoWell";
import { formatInches } from "@/lib/format";
import { demoItems } from "@/lib/tubulars/demoItems";
import { demoLocations, demoMovements } from "@/lib/tubulars/demoStock";
import { demoTally } from "@/lib/tubulars/demoTally";
import { stockLevels } from "@/lib/tubulars/stock";
import { PLAYGROUND_USER, Playground } from "../../playground";

/**
 * The tally builder over Demo-7's intermediate string. Open with
 * `?id=<demo tally id>` for the demo, or with no id for a new tally.
 * Sync is stubbed by the tests; run, reopen and delete need a signed-in user.
 */
export default function TallyPlayground() {
  const { well, sections } = demoWell();
  const wellLocation = demoLocations().find((l) => l.kind === "well")!.id;
  return (
    <Playground title="tally builder on Demo-7">
      <div className="mb-4 flex justify-end">
        <OutboxStatus userId={PLAYGROUND_USER} />
      </div>
      <TallyBuilder
        userId={PLAYGROUND_USER}
        well={{ id: well.id, name: well.name }}
        sections={sections.map((s) => ({
          id: s.id,
          label: `${formatInches(s.sizeIn)} hole (${s.plannedStartFt}–${s.plannedEndFt} ft)`,
          endFt: s.plannedEndFt,
          casingIn: s.casingSizeIn,
          casingLabel: s.casingSizeIn ? formatInches(s.casingSizeIn) : null,
        }))}
        items={demoItems()}
        wellStock={stockLevels(demoMovements()).filter(
          (l) => l.locationId === wellLocation,
        )}
        initial={{ ...demoTally(), wellId: well.id }}
        canEdit
      />
    </Playground>
  );
}
