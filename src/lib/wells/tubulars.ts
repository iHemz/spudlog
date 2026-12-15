import type { Item, ItemType, PipeRange } from "@/lib/tubulars/items";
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
