/**
 * Checks a new well's hole sections and planned curve before they are saved.
 * Each check returns plain-English messages; an empty list means it is fine.
 */
import type { HoleSection, PlanPoint } from "./types";

export type SectionInput = Omit<HoleSection, "id" | "wellId">;

/** Sections run top to bottom, touch end to start, get smaller, and stop at TD. */
export function checkSections(sections: SectionInput[], plannedTdFt: number): string[] {
  const errors: string[] = [];
  if (sections.length === 0) return ["Add at least one hole section."];

  const sorted = [...sections].sort((a, b) => a.plannedStartFt - b.plannedStartFt);
  sorted.forEach((s, i) => {
    const label = `Section ${i + 1}`;
    if (!(s.sizeIn > 0)) errors.push(`${label}: enter the bit size.`);
    if (!(s.plannedEndFt > s.plannedStartFt)) {
      errors.push(`${label}: the bottom depth must be deeper than the top.`);
    }
    if (s.casingSizeIn !== null && s.casingSizeIn >= s.sizeIn) {
      errors.push(`${label}: casing must be smaller than the hole it goes in.`);
    }
    const prev = sorted[i - 1];
    if (!prev) return;
    if (s.plannedStartFt < prev.plannedEndFt) {
      errors.push(`${label} starts at ${s.plannedStartFt} ft, inside section ${i} (ends ${prev.plannedEndFt} ft).`);
    } else if (s.plannedStartFt > prev.plannedEndFt) {
      errors.push(`${label} starts at ${s.plannedStartFt} ft, leaving a gap after ${prev.plannedEndFt} ft.`);
    }
    if (s.sizeIn >= prev.sizeIn) errors.push(`${label}: each hole must be smaller than the one above.`);
  });

  const last = sorted[sorted.length - 1];
  if (last.plannedEndFt > plannedTdFt) {
    errors.push(`The last section ends at ${last.plannedEndFt} ft, below the planned TD of ${plannedTdFt} ft.`);
  }
  return errors;
}

/** The curve needs a start and an end, and must not go past TD. */
export function checkPlan(plan: PlanPoint[], plannedTdFt: number): string[] {
  if (plan.length < 2) return ["Paste at least two plan rows: the start and the day you reach TD."];
  const deepest = Math.max(...plan.map((p) => p.plannedDepthFt));
  if (deepest > plannedTdFt) {
    return [`The plan reaches ${deepest} ft, deeper than the planned TD of ${plannedTdFt} ft.`];
  }
  return [];
}
