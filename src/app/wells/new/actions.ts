"use server";

import { canWriteDrilling } from "@/lib/auth/roles";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parseWellSetup, toRpcArgs } from "@/lib/wells/setupForm";

export interface NewWellInput {
  fields: Record<string, string>;
  sections: Record<string, string>[];
  planText: string;
}

/**
 * Saves a new well, its sections and its plan in one call. Called with plain
 * values rather than FormData because the form's sections are a list.
 */
export async function createWell(input: NewWellInput): Promise<{ errors: string[] }> {
  const member = await requireMember();
  if (!canWriteDrilling(member.role)) return { errors: ["Only admins and engineers can create wells."] };

  const parsed = parseWellSetup(input.fields, input.sections, input.planText);
  if (!parsed.ok) return { errors: parsed.errors };

  const supabase = await createSupabaseServerClient();
  const { data: id, error } = await supabase.rpc("create_well", toRpcArgs(parsed.data));
  if (error) {
    if (error.message.includes("wells_company_id_name_key")) {
      return { errors: [`A well called "${parsed.data.well.name}" already exists.`] };
    }
    return { errors: [`Could not save the well: ${error.message}`] };
  }
  redirect(`/wells/${id}`);
}
