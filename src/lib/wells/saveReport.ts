import { canWriteDrilling } from "@/lib/auth/roles";
import "server-only";
import { z } from "zod";
import type { Role } from "@/lib/auth/session";
import { checkReport, previousReport, toSavePayload } from "@/lib/drilling/dailyReport";
import type { WellData } from "@/lib/drilling/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loadWell } from "./queries";
import { reportSchema } from "./reportSchema";

/** One report as the device sends it, from the form or the offline outbox. */
export const syncItemSchema = z.object({
  wellId: z.uuid(),
  clientUpdatedAt: z.iso.datetime({ offset: true }),
  report: z.unknown(),
});
export type SyncItem = z.infer<typeof syncItemSchema>;

export type SaveOutcome =
  | { id: string | null; status: "created" | "updated" }
  /** The server already holds exactly this edit (a replay): nothing changed. */
  | { id: string | null; status: "stale" }
  /** Someone saved a newer edit of this report: this one was not applied. */
  | { id: string | null; status: "conflict" }
  /** The report itself is wrong; retrying the same payload won't help. */
  | { id: string | null; status: "rejected"; errors: string[] };

const reportId = (raw: unknown) =>
  typeof raw === "object" && raw !== null && "id" in raw && typeof raw.id === "string" ? raw.id : null;

/**
 * Validates and saves reports for the signed-in member, in date order so a
 * report can build on the one before it in the same batch. Each item gets
 * its own outcome; one bad report doesn't block the rest.
 */
export async function saveReports(role: Role, items: SyncItem[]): Promise<SaveOutcome[]> {
  const wells = new Map<string, WellData | null>();
  const supabase = await createSupabaseServerClient();
  const date = (i: SyncItem) => String((i.report as { reportDate?: unknown })?.reportDate ?? "");
  const order = items.map((item, index) => ({ item, index })).sort((a, b) => date(a.item).localeCompare(date(b.item)));

  const outcomes: SaveOutcome[] = new Array(items.length);
  for (const { item, index } of order) {
    const id = reportId(item.report);
    const reject = (errors: string[]): SaveOutcome => ({ id, status: "rejected", errors });

    if (!canWriteDrilling(role)) {
      outcomes[index] = reject(["Viewers can't write reports."]);
      continue;
    }
    const parsed = reportSchema.safeParse(item.report);
    if (!parsed.success) {
      outcomes[index] = reject([...new Set(parsed.error.issues.map((i) => i.message))]);
      continue;
    }
    const input = parsed.data;

    // Reload after each save so the next report in the batch sees it.
    const data = wells.has(item.wellId) ? wells.get(item.wellId)! : await loadWell(item.wellId);
    if (!data) {
      outcomes[index] = reject(["This well no longer exists, or you can't see it."]);
      continue;
    }
    const errors = checkReport(input, { well: data.well, reports: data.reports });
    if (errors.length) {
      wells.set(item.wellId, data);
      outcomes[index] = reject(errors);
      continue;
    }

    const previousDepthFt = previousReport(data.reports, input.reportDate)?.depth0600Ft ?? 0;
    const { data: result, error } = await supabase.rpc(
      "save_daily_report",
      toSavePayload(input, { wellId: item.wellId, previousDepthFt, clientUpdatedAt: item.clientUpdatedAt }),
    );
    if (error) {
      // Constraint violations (23xxx) and refusals raised by the function
      // (P0001) are about this report; anything else is the server's fault
      // and is thrown so the device keeps the report and retries.
      if (error.code?.startsWith("23") || error.code === "P0001") {
        outcomes[index] = reject([`The database refused this report: ${error.message}`]);
        continue;
      }
      throw new Error(`Could not save the report: ${error.message}`);
    }
    wells.delete(item.wellId);
    if (result === "stale" && (await serverIsNewer(input.id, item.clientUpdatedAt))) {
      outcomes[index] = { id, status: "conflict" };
    } else {
      outcomes[index] = { id, status: result as "created" | "updated" | "stale" };
    }
  }
  return outcomes;
}

/** After a "stale" save: was it a replay (same edit) or did a newer edit win? */
async function serverIsNewer(id: string, clientUpdatedAt: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("daily_reports").select("client_updated_at").eq("id", id).maybeSingle();
  return data ? Date.parse(data.client_updated_at) > Date.parse(clientUpdatedAt) : false;
}
