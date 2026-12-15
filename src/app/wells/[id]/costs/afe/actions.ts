"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canWriteCosts } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { checkAfe, COST_BUCKETS, CURRENCIES } from "@/lib/costs/afe";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loadWell } from "@/lib/wells/queries";

const afeSchema = z.object({
  wellId: z.uuid(),
  fxRateUsdNgn: z.number().positive().nullable(),
  overrunWarnPct: z.number().gt(0).max(100),
  lines: z
    .array(
      z.object({
        bucket: z.enum(COST_BUCKETS),
        sectionId: z.uuid().nullable(),
        budgetAmount: z.number().min(0).finite(),
        currency: z.enum(CURRENCIES),
      }),
    )
    .max(200),
});
export type AfeInput = z.input<typeof afeSchema>;

/** Saves the whole AFE and the well's cost settings. RLS decides who may. */
export async function saveAfe(input: AfeInput): Promise<{ errors: string[]; saved?: boolean }> {
  const member = await requireMember();
  if (!canWriteCosts(member.role)) return { errors: ["Viewers can't change the AFE."] };
  const parsed = afeSchema.safeParse(input);
  if (!parsed.success) return { errors: ["Some values aren't valid; check the amounts and the exchange rate."] };
  const { wellId, lines, fxRateUsdNgn, overrunWarnPct } = parsed.data;

  const well = await loadWell(wellId);
  if (!well) return { errors: ["Well not found."] };
  const sectionIds = new Set(well.sections.map((s) => s.id));
  if (lines.some((l) => l.sectionId && !sectionIds.has(l.sectionId))) return { errors: ["A line names a section of another well."] };
  const problems = checkAfe(lines, fxRateUsdNgn, well.sections);
  if (problems.length) return { errors: problems };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("save_afe", {
    target_well: wellId,
    lines: lines.map((l) => ({ bucket: l.bucket, section_id: l.sectionId, budget_amount: l.budgetAmount, currency: l.currency })),
    fx_rate: fxRateUsdNgn,
    warn_pct: overrunWarnPct,
  });
  if (error) return { errors: [`Could not save the AFE: ${error.message}`] };
  revalidatePath(`/wells/${wellId}/costs`);
  return { errors: [], saved: true };
}
