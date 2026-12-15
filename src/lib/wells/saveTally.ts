import "server-only";
import { z } from "zod";
import { canWriteTubulars } from "@/lib/auth/roles";
import type { Role } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { checkTally, LINE_KINDS, type TallyInput } from "@/lib/tubulars/tally";
import type { SaveOutcome } from "./saveReport";
import { listItems } from "./tubulars";

const num = z.number().finite();
export const tallySchema = z.object({
  id: z.uuid(),
  sectionId: z.uuid().nullable(),
  stringName: z.string().max(120),
  targetShoeFt: num.nullable(),
  targetHangerFt: num.nullable(),
  rkbElevationFt: num.nullable(),
  lines: z
    .array(
      z.object({
        id: z.uuid(),
        itemId: z.uuid().nullable(),
        jointNo: z.string().max(20),
        lengthFt: num,
        kind: z.enum(LINE_KINDS),
        note: z.string().max(200),
      }),
    )
    .max(800, "A tally holds at most 800 lines."),
});

/** One tally as the device sends it, from the builder or the offline outbox. */
export const tallySyncItemSchema = z.object({
  wellId: z.uuid(),
  clientUpdatedAt: z.iso.datetime({ offset: true }),
  tally: z.unknown(),
});
export type TallySyncItem = z.infer<typeof tallySyncItemSchema>;

const tallyId = (raw: unknown) =>
  typeof raw === "object" &&
  raw !== null &&
  "id" in raw &&
  typeof raw.id === "string"
    ? raw.id
    : null;

/**
 * Validates and saves tallies for the signed-in member, each on its own: one
 * bad tally doesn't block the rest. Same outcomes as daily reports (ADR-005).
 */
export async function saveTallies(
  role: Role,
  items: TallySyncItem[],
): Promise<SaveOutcome[]> {
  const supabase = await createSupabaseServerClient();
  const catalogue = await listItems();
  const outcomes: SaveOutcome[] = [];
  for (const item of items) {
    const id = tallyId(item.tally);
    const reject = (errors: string[]): SaveOutcome => ({
      id,
      status: "rejected",
      errors,
    });
    if (!canWriteTubulars(role)) {
      outcomes.push(
        reject([
          "Only admins, engineers and materials users can write tallies.",
        ]),
      );
      continue;
    }
    const parsed = tallySchema.safeParse(item.tally);
    if (!parsed.success) {
      outcomes.push(
        reject([...new Set(parsed.error.issues.map((i) => i.message))]),
      );
      continue;
    }
    const tally: TallyInput = parsed.data;
    const { errors } = checkTally(tally, { items: catalogue });
    if (errors.length) {
      outcomes.push(reject(errors));
      continue;
    }
    const { data: result, error } = await supabase.rpc("save_tally", {
      tally: {
        id: tally.id,
        well_id: item.wellId,
        section_id: tally.sectionId,
        string_name: tally.stringName.trim(),
        target_shoe_ft: tally.targetShoeFt,
        target_hanger_ft: tally.targetHangerFt,
        rkb_elevation_ft: tally.rkbElevationFt,
        client_updated_at: item.clientUpdatedAt,
      },
      lines: tally.lines.map((l) => ({
        id: l.id,
        item_id: l.itemId,
        joint_no: l.jointNo,
        measured_length_ft: l.lengthFt,
        kind: l.kind,
        note: l.note,
      })),
    });
    if (error) {
      // About this tally (a constraint, or a refusal such as "already run"): say so.
      // Anything else is the server's fault: throw, so the device keeps it and retries.
      if (error.code?.startsWith("23") || error.code === "P0001") {
        outcomes.push(
          reject([
            error.code === "P0001"
              ? error.message
              : `The database refused this tally: ${error.message}`,
          ]),
        );
        continue;
      }
      throw new Error(`Could not save the tally: ${error.message}`);
    }
    if (result === "stale") {
      const { data } = await supabase
        .from("tallies")
        .select("client_updated_at")
        .eq("id", tally.id)
        .maybeSingle();
      const newer =
        data &&
        Date.parse(String(data.client_updated_at)) >
          Date.parse(item.clientUpdatedAt);
      outcomes.push({ id, status: newer ? "conflict" : "stale" });
    } else {
      outcomes.push({ id, status: result as "created" | "updated" });
    }
  }
  return outcomes;
}
