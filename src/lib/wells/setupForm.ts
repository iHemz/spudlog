/**
 * Turns the new-well form into the rows create_well saves. Shared by the
 * browser (live feedback) and the server action (the check that counts).
 */
import { z } from "zod";
import { parsePlan } from "@/lib/drilling/planImport";
import type { PlanPoint, WellStatus } from "@/lib/drilling/types";
import { checkPlan, checkSections, type SectionInput } from "@/lib/drilling/wellSetup";

export const WELL_STATUSES = ["planned", "drilling", "completed", "suspended"] as const satisfies readonly WellStatus[];

const positive = (what: string) =>
  z.coerce.number({ error: `Enter the ${what}.` }).positive(`Enter the ${what}.`);

const optionalPositive = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? null : v),
  z.coerce.number().positive().nullable(),
);

export const wellSchema = z.object({
  name: z.string().trim().min(1, "Enter the well name.").max(80),
  field: z.string().trim().max(80).default(""),
  rig: z.string().trim().max(80).default(""),
  spudDate: z.iso.date("Enter the spud date (planned or actual)."),
  plannedTdFt: positive("planned TD"),
  status: z.enum(WELL_STATUSES).default("planned"),
});

const sectionSchema = z.object({
  sizeIn: positive("bit size"),
  plannedStartFt: z.coerce.number().min(0, "Section depths cannot be negative."),
  plannedEndFt: z.coerce.number().min(0, "Section depths cannot be negative."),
  casingSizeIn: optionalPositive,
  plannedDays: z.coerce.number().min(0).default(0),
});

export type WellInput = z.infer<typeof wellSchema>;

export interface WellSetup {
  well: WellInput;
  sections: SectionInput[];
  plan: PlanPoint[];
}

/** Everything wrong with the form, in the order a person would fix it. */
export function parseWellSetup(
  fields: Record<string, unknown>,
  rawSections: unknown[],
  planText: string,
): { ok: true; data: WellSetup } | { ok: false; errors: string[] } {
  const well = wellSchema.safeParse(fields);
  const sections = z.array(sectionSchema).safeParse(rawSections);
  const plan = parsePlan(planText);

  const errors: string[] = [];
  if (!well.success) errors.push(...well.error.issues.map((i) => i.message));
  if (!sections.success) errors.push(...new Set(sections.error.issues.map((i) => i.message)));
  errors.push(...plan.errors);
  if (errors.length || !well.success || !sections.success) return { ok: false, errors };

  errors.push(...checkSections(sections.data, well.data.plannedTdFt));
  errors.push(...checkPlan(plan.points, well.data.plannedTdFt));
  if (errors.length) return { ok: false, errors };
  return { ok: true, data: { well: well.data, sections: sections.data, plan: plan.points } };
}

/** The JSON shapes create_well expects (snake_case, like the tables). */
export function toRpcArgs({ well, sections, plan }: WellSetup) {
  return {
    well: {
      name: well.name,
      field: well.field,
      rig: well.rig,
      spud_date: well.spudDate,
      planned_td_ft: well.plannedTdFt,
      status: well.status,
    },
    sections: sections.map((s) => ({
      size_in: s.sizeIn,
      planned_start_ft: s.plannedStartFt,
      planned_end_ft: s.plannedEndFt,
      casing_size_in: s.casingSizeIn,
      planned_days: s.plannedDays,
    })),
    plan: plan.map((p) => ({ day: p.day, planned_depth_ft: p.plannedDepthFt })),
  };
}
