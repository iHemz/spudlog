import type { Item, ItemType, PipeRange } from "@/lib/tubulars/items";
import type {
  Location,
  LocationKind,
  Movement,
  MovementKind,
} from "@/lib/tubulars/stock";
import type { StringNeed } from "@/lib/tubulars/needs";
import type { LineKind, Tally, TallyStatus } from "@/lib/tubulars/tally";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Row = Record<string, unknown>;
const numOrNull = (v: unknown) =>
  v === null || v === undefined ? null : Number(v);

export const toItem = (r: Row): Item => ({
  id: String(r.id),
  type: r.type as ItemType,
  odIn: numOrNull(r.od_in),
  weightLbft: numOrNull(r.weight_lbft),
  grade: String(r.grade ?? ""),
  connection: String(r.connection ?? ""),
  range: (r.range as PipeRange | "") ?? "",
  description: String(r.description ?? ""),
  standardName: String(r.standard_name),
});

/** The company's item catalogue, by name. RLS keeps it to the member's company. */
export async function listItems(): Promise<Item[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("items")
    .select(
      "id, type, od_in, weight_lbft, grade, connection, range, description, standard_name",
    )
    .order("standard_name");
  if (error) throw new Error(`Could not load the catalogue: ${error.message}`);
  return (data as Row[]).map(toItem);
}

export const toLocation = (r: Row): Location => ({
  id: String(r.id),
  name: String(r.name),
  kind: r.kind as LocationKind,
  wellId: (r.well_id as string | null) ?? null,
});

/** Yards, wells and vendors, by name. */
export async function listLocations(): Promise<Location[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("locations")
    .select("id, name, kind, well_id")
    .order("name");
  if (error) throw new Error(`Could not load locations: ${error.message}`);
  return (data as Row[]).map(toLocation);
}

const toMovement = (r: Row): Movement => ({
  id: String(r.id),
  itemId: String(r.item_id),
  fromLocationId: (r.from_location_id as string | null) ?? null,
  toLocationId: (r.to_location_id as string | null) ?? null,
  kind: r.kind as MovementKind,
  joints: Number(r.joints),
  lengthFt: numOrNull(r.length_ft),
  movedOn: String(r.moved_on),
  reference: String(r.reference ?? ""),
  note: String(r.note ?? ""),
  tallyId: (r.tally_id as string | null) ?? null,
});

/** Every movement, newest first. Stock is their sum. */
export async function listMovements(): Promise<Movement[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("movements")
    .select(
      "id, item_id, from_location_id, to_location_id, kind, joints, length_ft, moved_on, reference, note, tally_id",
    )
    .order("moved_on", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load movements: ${error.message}`);
  return (data as Row[]).map(toMovement);
}

/** Just the wells' names, for choosing a destination. */
export async function listWellNames(): Promise<{ id: string; name: string }[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("wells")
    .select("id, name")
    .order("name");
  if (error) throw new Error(`Could not load wells: ${error.message}`);
  return (data as Row[]).map((r) => ({
    id: String(r.id),
    name: String(r.name),
  }));
}

export const toTally = (r: Row): Tally => ({
  id: String(r.id),
  wellId: String(r.well_id),
  sectionId: r.section_id ? String(r.section_id) : null,
  stringName: String(r.string_name),
  targetShoeFt: numOrNull(r.target_shoe_ft),
  targetHangerFt: numOrNull(r.target_hanger_ft),
  rkbElevationFt: numOrNull(r.rkb_elevation_ft),
  status: r.status as TallyStatus,
  runOn: r.run_on ? String(r.run_on) : null,
  clientUpdatedAt: String(r.client_updated_at),
  lines: ((r.tally_lines as Row[] | undefined) ?? [])
    .sort((a, b) => Number(a.position) - Number(b.position))
    .map((l) => ({
      id: String(l.id),
      itemId: l.item_id ? String(l.item_id) : null,
      jointNo: String(l.joint_no ?? ""),
      lengthFt: Number(l.measured_length_ft),
      kind: l.kind as LineKind,
      note: String(l.note ?? ""),
    })),
});

const TALLY_COLUMNS =
  "id, well_id, section_id, string_name, target_shoe_ft, target_hanger_ft, rkb_elevation_ft, status, run_on, client_updated_at, created_at, tally_lines (id, position, item_id, joint_no, measured_length_ft, kind, note)";

/** Tallies with their lines, newest first: one well's, or every well's. */
export async function listTallies(wellId?: string): Promise<Tally[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("tallies").select(TALLY_COLUMNS);
  if (wellId) query = query.eq("well_id", wellId);
  const { data, error } = await query.order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load the tallies: ${error.message}`);
  return (data as Row[]).map(toTally);
}

/** Movements at one well's location, for its stock; empty when the well has none yet. */
export async function wellLocationId(wellId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("locations")
    .select("id")
    .eq("well_id", wellId)
    .maybeSingle();
  return data ? String(data.id) : null;
}

export const toNeed = (r: Row): StringNeed => ({
  id: String(r.id),
  wellId: String(r.well_id),
  sectionId: r.section_id ? String(r.section_id) : null,
  itemId: String(r.item_id),
  jointsNeeded: Number(r.joints_needed),
});

/** Every well's string needs. */
export async function listNeeds(): Promise<StringNeed[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("string_needs")
    .select("id, well_id, section_id, item_id, joints_needed");
  if (error) throw new Error(`Could not load the needs: ${error.message}`);
  return (data as Row[]).map(toNeed);
}

export interface SectionChoice {
  id: string;
  wellId: string;
  sizeIn: number;
  startFt: number;
  endFt: number;
  casingIn: number | null;
}

/** Every well's hole sections, shallowest first. */
export async function listSections(): Promise<SectionChoice[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("hole_sections")
    .select("id, well_id, size_in, planned_start_ft, planned_end_ft, casing_size_in")
    .order("planned_start_ft");
  if (error) throw new Error(`Could not load the hole sections: ${error.message}`);
  return (data as Row[]).map((r) => ({
    id: String(r.id),
    wellId: String(r.well_id),
    sizeIn: Number(r.size_in),
    startFt: Number(r.planned_start_ft),
    endFt: Number(r.planned_end_ft),
    casingIn: numOrNull(r.casing_size_in),
  }));
}
