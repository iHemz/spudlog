/** Everything the public pipe demo and the seed load, in one place. */
import { demoWell } from "../drilling/demoWell";
import { demoItems } from "./demoItems";
import { demoNeeds } from "./demoNeeds";
import { demoLocations, demoMovements } from "./demoStock";
import { demoTally } from "./demoTally";

export function demoTubulars() {
  const { well, sections } = demoWell();
  return {
    well,
    wells: [{ id: well.id, name: well.name }],
    sections: sections.map((s) => ({
      id: s.id,
      wellId: s.wellId,
      sizeIn: s.sizeIn,
      startFt: s.plannedStartFt,
      endFt: s.plannedEndFt,
      casingIn: s.casingSizeIn,
    })),
    items: demoItems(),
    locations: demoLocations(),
    movements: demoMovements(),
    needs: demoNeeds(),
    tally: { ...demoTally(), wellId: well.id },
  };
}
