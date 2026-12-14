/**
 * The shape of a daily report sent to the server. The browser builds it, but
 * the server never trusts that: it re-parses with this schema, then runs the
 * drilling checks (checkReport) before saving.
 */
import { z } from "zod";
import { ACTIVITY_CODES, NPT_CATEGORIES } from "@/lib/drilling/types";

const nullableNumber = z.number().nonnegative().nullable();

export const lineSchema = z.object({
  fromTime: z.string(),
  toTime: z.string(),
  code: z.enum(ACTIVITY_CODES),
  description: z.string().max(500),
  nptCategory: z.enum(NPT_CATEGORIES).nullable(),
  vendor: z.string().max(120),
});

export const reportSchema = z.object({
  id: z.uuid(),
  reportDate: z.iso.date("Enter the report date."),
  depth0600Ft: z.number({ error: "Enter the depth at 06:00." }).nonnegative(),
  sectionId: z.uuid().nullable(),
  mudWeightPpg: nullableNumber,
  lossesBbl: nullableNumber,
  bitBha: z.string().max(200),
  remarks: z.string().max(2000),
  lines: z.array(lineSchema).max(48, "That's more lines than a day can hold."),
});
