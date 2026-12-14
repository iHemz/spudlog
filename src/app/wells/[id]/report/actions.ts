"use server";

import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth/session";
import { checkReport, previousReport, toSavePayload } from "@/lib/drilling/dailyReport";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loadWell } from "@/lib/wells/queries";
import { reportSchema } from "@/lib/wells/reportSchema";

/** Saves a daily report with its lines and NPT, then returns to the well. */
export async function saveReport(
  wellId: string,
  raw: unknown,
  clientUpdatedAt: string,
): Promise<{ errors: string[] }> {
  const member = await requireMember();
  if (member.role === "viewer") return { errors: ["Viewers can't write reports."] };

  const parsed = reportSchema.safeParse(raw);
  if (!parsed.success) return { errors: [...new Set(parsed.error.issues.map((i) => i.message))] };
  const input = parsed.data;

  const data = await loadWell(wellId);
  if (!data) return { errors: ["This well no longer exists, or you can't see it."] };
  const errors = checkReport(input, { well: data.well, reports: data.reports });
  if (errors.length) return { errors };

  const previousDepthFt = previousReport(data.reports, input.reportDate)?.depth0600Ft ?? 0;
  const supabase = await createSupabaseServerClient();
  const { data: result, error } = await supabase.rpc(
    "save_daily_report",
    toSavePayload(input, { wellId, previousDepthFt, clientUpdatedAt }),
  );
  if (error) return { errors: [`Could not save the report: ${error.message}`] };
  if (result === "stale") {
    return { errors: ["A newer edit of this report is already saved. Reload to see it."] };
  }
  redirect(`/wells/${wellId}`);
}
