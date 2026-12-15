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
} from "@/lib/tubulars/items";
import { listItems } from "@/lib/wells/tubulars";

export type Result = { errors: string[]; id?: string };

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

  const item = normaliseItem(raw);
  const row = {
    type: item.type,
    od_in: item.odIn,
    weight_lbft: item.weightLbft,
    grade: item.grade,
    connection: item.connection,
    range: item.range,
    description: item.description,
    standard_name: standardName(item),
  };
  const supabase = await createSupabaseServerClient();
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
