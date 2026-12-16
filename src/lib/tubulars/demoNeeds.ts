/**
 * Demo-7's string needs, over demoItems() and demoWell()'s sections, sized
 * with suggestJoints. Against the demo stock the 13-3/8" and 9-5/8" are
 * covered at the well; the 7" and the tubing are short in the yards.
 */
import { demoItems } from "./demoItems";
import type { StringNeed } from "./needs";

const WELL = "00000000-0000-4000-8000-000000000001";
const section = (n: number) =>
  `00000000-0000-4000-8000-${String(100 + n).padStart(12, "0")}`;
const id = (n: number) =>
  `00000000-0000-4000-d000-${String(n).padStart(12, "0")}`;

export function demoNeeds(): StringNeed[] {
  const [, surface, intermediate, production, tubing] = demoItems().map(
    (i) => i.id,
  );
  return [
    {
      id: id(1),
      wellId: WELL,
      sectionId: section(1),
      itemId: surface,
      jointsNeeded: 31,
    },
    {
      id: id(2),
      wellId: WELL,
      sectionId: section(2),
      itemId: intermediate,
      jointsNeeded: 129,
    },
    {
      id: id(3),
      wellId: WELL,
      sectionId: section(3),
      itemId: production,
      jointsNeeded: 218,
    },
    // Tubing to the bottom of the 6" hole.
    {
      id: id(4),
      wellId: WELL,
      sectionId: null,
      itemId: tubing,
      jointsNeeded: 333,
    },
  ];
}
