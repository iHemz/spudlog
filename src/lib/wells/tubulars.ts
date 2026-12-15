import type { Item, ItemType, PipeRange } from "@/lib/tubulars/items";
import type {
  Location,
  LocationKind,
  Movement,
  MovementKind,
} from "@/lib/tubulars/stock";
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
