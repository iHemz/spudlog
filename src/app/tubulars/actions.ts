"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canWriteTubulars } from "@/lib/auth/roles";
import { requireMember, type Member } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  checkItem,
  ITEM_TYPES,
  normaliseItem,
  PIPE_RANGES,
  standardName,
  type ItemInput,
} from "@/lib/tubulars/items";
import {
  checkMovement,
  locationChoices,
  MOVEMENT_KINDS,
  stockLevels,
  WELL_CHOICE,
} from "@/lib/tubulars/stock";
import { planStockImport } from "@/lib/tubulars/stockImport";
import {
  listItems,
  listLocations,
  listMovements,
  listWellNames,
} from "@/lib/wells/tubulars";

export type Result = { errors: string[]; id?: string; count?: number };

async function tubularsWriter(): Promise<Member | Result> {
  const member = await requireMember();
  return canWriteTubulars(member.role)
    ? member
    : { errors: ["Your role can't change the pipe catalogue."] };
}
const isResult = (x: Member | Result): x is Result => "errors" in x;

const itemSchema = z.object({
  id: z.uuid().nullable(),
  type: z.enum(ITEM_TYPES),
  odIn: z.number().positive().lt(60).nullable(),
  weightLbft: z.number().positive().lt(1000).nullable(),
  grade: z.string().max(40),
  connection: z.string().max(80),
  range: z.enum([...PIPE_RANGES, ""]),
  description: z.string().max(200),
});
export type ItemForm = z.input<typeof itemSchema>;

/** Adds or edits an item. Duplicates are refused; doubtful values are saved and land in the cleanup list. */
export async function saveItem(input: ItemForm): Promise<Result> {
  const member = await tubularsWriter();
  if (isResult(member)) return member;
  const parsed = itemSchema.safeParse(input);
  if (!parsed.success)
    return { errors: ["Check the size and weight: numbers only."] };
  const { id, ...raw } = parsed.data;
  const check = checkItem(raw, await listItems(), id);
  if (check.errors.length) return { errors: check.errors };

  const supabase = await createSupabaseServerClient();
  const row = itemRow(raw);
  const { data, error } = id
    ? await supabase
        .from("items")
        .update(row)
        .eq("id", id)
        .select("id")
        .single()
    : await supabase
        .from("items")
        .insert({
          ...row,
          company_id: member.company.id,
          created_by: member.userId,
        })
        .select("id")
        .single();
  if (error) {
    return {
      errors: [
        error.code === "23505"
          ? `${row.standard_name} is already in the catalogue.`
          : `Could not save the item: ${error.message}`,
      ],
    };
  }
  revalidatePath("/tubulars", "layout");
  return { errors: [], id: String(data.id) };
}

/** The item as a row: tidied, with its standard name. */
function itemRow(raw: ItemInput) {
  const item = normaliseItem(raw);
  return {
    type: item.type,
    od_in: item.odIn,
    weight_lbft: item.weightLbft,
    grade: item.grade,
    connection: item.connection,
    range: item.range,
    description: item.description,
    standard_name: standardName(item),
  };
}

export async function deleteItem(id: string): Promise<Result> {
  const member = await tubularsWriter();
  if (isResult(member)) return member;
  if (!z.uuid().safeParse(id).success) return { errors: ["Item not found."] };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("items").delete().eq("id", id);
  if (error) {
    return {
      errors: [
        error.code === "23503"
          ? "Stock, a tally or a well's needs still use this item, so it stays. Edit it instead."
          : `Could not delete the item: ${error.message}`,
      ],
    };
  }
  revalidatePath("/tubulars", "layout");
  return { errors: [] };
}

// ── Locations ───────────────────────────────────────────────────────────

const locationSchema = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(["yard", "vendor"]),
});

/** Adds a yard or a vendor. Wells get theirs when pipe first goes to them. */
export async function addLocation(
  input: z.input<typeof locationSchema>,
): Promise<Result> {
  const member = await tubularsWriter();
  if (isResult(member)) return member;
  const parsed = locationSchema.safeParse(input);
  if (!parsed.success) return { errors: ["Enter the location's name."] };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("locations")
    .insert({
      company_id: member.company.id,
      name: parsed.data.name,
      kind: parsed.data.kind,
    })
    .select("id")
    .single();
  if (error) {
    return {
      errors: [
        error.code === "23505"
          ? `${parsed.data.name} is already a location.`
          : `Could not add the location: ${error.message}`,
      ],
    };
  }
  revalidatePath("/tubulars", "layout");
  return { errors: [], id: String(data.id) };
}

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** A location id, making the well's location first when given `well:<id>`. */
async function resolveLocation(
  supabase: Supabase,
  member: Member,
  choice: string | null,
): Promise<string | null> {
  if (!choice?.startsWith(WELL_CHOICE)) return choice;
  const wellId = choice.slice(WELL_CHOICE.length);
  const existing = await supabase
    .from("locations")
    .select("id")
    .eq("well_id", wellId)
    .maybeSingle();
  if (existing.data) return String(existing.data.id);
  const well = await supabase
    .from("wells")
    .select("name")
    .eq("id", wellId)
    .maybeSingle();
  if (!well.data) throw new Error("Well not found.");
  const name = String(well.data.name);
  // A yard may already be called the well's name: then "(well)" tells them apart.
  for (const candidate of [name, `${name} (well)`]) {
    const { data, error } = await supabase
      .from("locations")
      .insert({
        company_id: member.company.id,
        name: candidate,
        kind: "well",
        well_id: wellId,
      })
      .select("id")
      .single();
    if (!error) return String(data.id);
    if (error.code !== "23505")
      throw new Error(`Could not add the well's location: ${error.message}`);
    const again = await supabase
      .from("locations")
      .select("id")
      .eq("well_id", wellId)
      .maybeSingle();
    if (again.data) return String(again.data.id);
  }
  throw new Error(
    `Locations called ${name} and ${name} (well) already exist: rename one, then try again.`,
  );
}

// ── Movements ───────────────────────────────────────────────────────────

const movementSchema = z.object({
  itemId: z.uuid(),
  fromLocationId: z.string().min(1).nullable(),
  toLocationId: z.string().min(1).nullable(),
  kind: z.enum(MOVEMENT_KINDS),
  joints: z.number().int().min(0),
  lengthFt: z.number().min(0).nullable(),
  movedOn: z.iso.date(),
  reference: z.string().trim().max(80),
  note: z.string().trim().max(300),
});
export type MovementForm = z.input<typeof movementSchema>;

/** Records a movement. Wrong shapes are refused; doubtful counts were shown on the form and are saved. */
export async function saveMovement(input: MovementForm): Promise<Result> {
  const member = await tubularsWriter();
  if (isResult(member)) return member;
  const parsed = movementSchema.safeParse(input);
  if (!parsed.success)
    return { errors: ["Check the joints, length and date."] };
  const m = parsed.data;
  const [items, locations, wells, movements] = await Promise.all([
    listItems(),
    listLocations(),
    listWellNames(),
    listMovements(),
  ]);
  const check = checkMovement(m, {
    items,
    locations: locationChoices(locations, wells),
    levels: stockLevels(movements),
    today: m.movedOn,
  });
  if (check.errors.length) return { errors: check.errors };

  const supabase = await createSupabaseServerClient();
  try {
    const from = await resolveLocation(supabase, member, m.fromLocationId);
    const to = await resolveLocation(supabase, member, m.toLocationId);
    const { data, error } = await supabase
      .from("movements")
      .insert({
        company_id: member.company.id,
        item_id: m.itemId,
        from_location_id: from,
        to_location_id: to,
        kind: m.kind,
        joints: m.joints,
        length_ft: m.lengthFt,
        moved_on: m.movedOn,
        reference: m.reference,
        note: m.note,
        created_by: member.userId,
      })
      .select("id")
      .single();
    if (error)
      return { errors: [`Could not record the movement: ${error.message}`] };
    revalidatePath("/tubulars", "layout");
    return { errors: [], id: String(data.id) };
  } catch (e) {
    return { errors: [(e as Error).message] };
  }
}

/** Removes a movement recorded by mistake. A tally's run is undone from the tally. */
export async function deleteMovement(id: string): Promise<Result> {
  const member = await tubularsWriter();
  if (isResult(member)) return member;
  if (!z.uuid().safeParse(id).success)
    return { errors: ["Movement not found."] };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("movements")
    .delete()
    .eq("id", id)
    .is("tally_id", null)
    .select("id");
  if (error)
    return { errors: [`Could not delete the movement: ${error.message}`] };
  if (!data.length)
    return {
      errors: [
        "That movement is a tally's run: mark the tally as not run instead.",
      ],
    };
  revalidatePath("/tubulars", "layout");
  return { errors: [] };
}

// ── Stock sheet import ──────────────────────────────────────────────────

const importSchema = z.object({
  text: z.string().min(1).max(500_000),
  defaultLocationId: z.string().min(1).nullable(),
  movedOn: z.iso.date(),
  reference: z.string().trim().max(80),
});

/**
 * Brings in a stock sheet as opening stock: adds the new items and locations,
 * then one correction per row. Rows the preview refused are skipped.
 */
export async function importStock(
  input: z.input<typeof importSchema>,
): Promise<Result> {
  const member = await tubularsWriter();
  if (isResult(member)) return member;
  const parsed = importSchema.safeParse(input);
  if (!parsed.success)
    return { errors: ["Paste the stock sheet and choose the date."] };
  const { text, movedOn, reference } = parsed.data;
  const supabase = await createSupabaseServerClient();

  let defaultLocationId: string | null = null;
  try {
    defaultLocationId = await resolveLocation(
      supabase,
      member,
      parsed.data.defaultLocationId,
    );
  } catch (e) {
    return { errors: [(e as Error).message] };
  }
  const [items, locations, wells, movements] = await Promise.all([
    listItems(),
    listLocations(),
    listWellNames(),
    listMovements(),
  ]);
  const plan = planStockImport(text, {
    items,
    locations,
    wells,
    levels: stockLevels(movements),
    defaultLocationId,
  });
  if (!plan.rows.length)
    return {
      errors: plan.errors.length ? plan.errors : ["Nothing to import."],
    };

  // New items and locations first, once each; then the stock itself.
  const itemIds = new Map<string, string>();
  for (const r of plan.rows) {
    if (r.itemId || itemIds.has(r.itemName)) continue;
    const { data, error } = await supabase
      .from("items")
      .insert({
        ...itemRow(r.item),
        company_id: member.company.id,
        created_by: member.userId,
      })
      .select("id")
      .single();
    if (error)
      return {
        errors: [
          `Could not add ${r.itemName}: ${error.message}. No stock was imported.`,
        ],
      };
    itemIds.set(r.itemName, String(data.id));
  }
  const placeIds = new Map<string, string>();
  for (const r of plan.rows) {
    if (r.locationId || placeIds.has(r.locationName)) continue;
    if (r.newLocationWellId) {
      try {
        placeIds.set(
          r.locationName,
          (await resolveLocation(
            supabase,
            member,
            `${WELL_CHOICE}${r.newLocationWellId}`,
          ))!,
        );
      } catch (e) {
        return { errors: [`${(e as Error).message} No stock was imported.`] };
      }
      continue;
    }
    const { data, error } = await supabase
      .from("locations")
      .insert({
        company_id: member.company.id,
        name: r.locationName,
        kind: "yard",
      })
      .select("id")
      .single();
    if (error)
      return {
        errors: [
          `Could not add the location ${r.locationName}: ${error.message}. No stock was imported.`,
        ],
      };
    placeIds.set(r.locationName, String(data.id));
  }

  const { error } = await supabase.from("movements").insert(
    plan.rows.map((r) => ({
      company_id: member.company.id,
      item_id: r.itemId ?? itemIds.get(r.itemName),
      from_location_id: null,
      to_location_id: r.locationId ?? placeIds.get(r.locationName),
      kind: "correction",
      joints: r.joints,
      length_ft: r.lengthFt,
      moved_on: movedOn,
      reference: reference || "Stock sheet",
      note: "Opening stock, imported from the stock sheet",
      created_by: member.userId,
    })),
  );
  if (error) {
    return {
      errors: [
        `Could not save the stock: ${error.message}. New items and locations were added; import the sheet again.`,
      ],
    };
  }
  revalidatePath("/tubulars", "layout");
  return { errors: [], count: plan.rows.length };
}

/** Marks a saved tally as run: its pieces come off the well's stock. */
export async function runTally(input: {
  id: string;
  runOn: string;
}): Promise<Result> {
  const member = await tubularsWriter();
  if (isResult(member)) return member;
  const parsed = z
    .object({ id: z.uuid(), runOn: z.iso.date() })
    .safeParse(input);
  if (!parsed.success)
    return { errors: ["Choose the date the string was run."] };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("run_tally", {
    tally_id: parsed.data.id,
    run_on: parsed.data.runOn,
  });
  if (error)
    return {
      errors: [
        error.code === "P0001"
          ? error.message
          : `Could not mark it as run: ${error.message}`,
      ],
    };
  revalidatePath("/tubulars", "layout");
  return { errors: [] };
}

/** Puts a run tally back to draft, and its pipe back on the well's stock. */
export async function reopenTally(id: string): Promise<Result> {
  const member = await tubularsWriter();
  if (isResult(member)) return member;
  if (!z.uuid().safeParse(id).success) return { errors: ["Tally not found."] };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("reopen_tally", { tally_id: id });
  if (error) return { errors: [`Could not reopen it: ${error.message}`] };
  revalidatePath("/tubulars", "layout");
  return { errors: [] };
}

/** Deletes a draft tally. A run tally must be reopened first, so stock is never left short. */
export async function deleteTally(id: string): Promise<Result> {
  const member = await tubularsWriter();
  if (isResult(member)) return member;
  if (!z.uuid().safeParse(id).success) return { errors: ["Tally not found."] };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("tallies")
    .delete()
    .eq("id", id)
    .eq("status", "draft")
    .select("id");
  if (error) return { errors: [`Could not delete it: ${error.message}`] };
  if (!data?.length)
    return { errors: ["Only a draft tally can be deleted: reopen it first."] };
  revalidatePath("/tubulars", "layout");
  return { errors: [] };
}

const needSchema = z.object({
  wellId: z.uuid(),
  sectionId: z.uuid().nullable(),
  itemId: z.uuid(),
  jointsNeeded: z.number().int("Enter whole joints.").positive("Enter the joints needed.").max(5000),
});

/** Sets the joints a well (or one of its sections) needs of an item, replacing any figure already there. */
export async function saveNeed(input: z.input<typeof needSchema>): Promise<Result> {
  const member = await tubularsWriter();
  if (isResult(member)) return member;
  const parsed = needSchema.safeParse(input);
  if (!parsed.success) return { errors: [...new Set(parsed.error.issues.map((i) => i.message))] };
  const n = parsed.data;
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("string_needs").select("id").eq("well_id", n.wellId).eq("item_id", n.itemId);
  query = n.sectionId ? query.eq("section_id", n.sectionId) : query.is("section_id", null);
  const { data: existing } = await query.maybeSingle();
  const { error } = existing
    ? await supabase.from("string_needs").update({ joints_needed: n.jointsNeeded }).eq("id", existing.id)
    : await supabase.from("string_needs").insert({
        company_id: member.company.id,
        well_id: n.wellId,
        section_id: n.sectionId,
        item_id: n.itemId,
        joints_needed: n.jointsNeeded,
      });
  if (error) return { errors: [`Could not save the need: ${error.message}`] };
  revalidatePath("/tubulars", "layout");
  return { errors: [], id: existing ? String(existing.id) : undefined };
}

export async function deleteNeed(id: string): Promise<Result> {
  const member = await tubularsWriter();
  if (isResult(member)) return member;
  if (!z.uuid().safeParse(id).success) return { errors: ["Need not found."] };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("string_needs").delete().eq("id", id);
  if (error) return { errors: [`Could not delete it: ${error.message}`] };
  revalidatePath("/tubulars", "layout");
  return { errors: [] };
}
