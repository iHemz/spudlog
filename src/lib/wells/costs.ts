import type { AfeLine, CostBucket, Currency } from "@/lib/costs/afe";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface WellAfe {
  lines: AfeLine[];
  fxRateUsdNgn: number | null;
  overrunWarnPct: number;
}

type Row = Record<string, unknown>;

/** A well's AFE and cost settings. RLS returns nothing for another company's well. */
export async function loadAfe(wellId: string): Promise<WellAfe> {
  const supabase = await createSupabaseServerClient();
  const [lines, settings] = await Promise.all([
    supabase.from("afe_lines").select("bucket, section_id, budget_amount, currency").eq("well_id", wellId),
    supabase.from("well_settings").select("fx_rate_usd_ngn, overrun_warn_pct").eq("well_id", wellId).maybeSingle(),
  ]);
  if (lines.error) throw new Error(`Could not load the AFE: ${lines.error.message}`);
  if (settings.error) throw new Error(`Could not load cost settings: ${settings.error.message}`);
  const s = settings.data as Row | null;
  return {
    lines: (lines.data as Row[]).map((r) => ({
      bucket: r.bucket as CostBucket,
      sectionId: (r.section_id as string | null) ?? null,
      budgetAmount: Number(r.budget_amount),
      currency: r.currency as Currency,
    })),
    fxRateUsdNgn: s?.fx_rate_usd_ngn == null ? null : Number(s.fx_rate_usd_ngn),
    overrunWarnPct: s?.overrun_warn_pct == null ? 90 : Number(s.overrun_warn_pct),
  };
}
