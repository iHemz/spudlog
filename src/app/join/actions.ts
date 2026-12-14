"use server";

import { redirect } from "next/navigation";
import { joinSchema, parseForm, type FormState } from "@/lib/auth/forms";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const REASONS: [RegExp, string][] = [
  [/different email/, "This invitation is for a different email address. Sign out and sign in with the invited one."],
  [/already belongs/, "You already belong to a company. Ask its admin to remove you first."],
  [/not found|expired/, "This invitation has expired or was already used. Ask for a new link."],
  [/not signed in/, "Sign in first."],
];

/** Joins the company on the invitation, then opens its wells. */
export async function acceptInvitation(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(joinSchema, formData);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("accept_invitation", {
    invite_token: parsed.data.token,
    full_name: parsed.data.fullName,
  });
  if (error) {
    const reason = REASONS.find(([re]) => re.test(error.message));
    return { error: reason?.[1] ?? `Could not join: ${error.message}` };
  }
  redirect("/wells");
}
