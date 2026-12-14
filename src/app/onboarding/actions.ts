"use server";

import { redirect } from "next/navigation";
import { companySchema, parseForm, type FormState } from "@/lib/auth/forms";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** First sign-in: create the user's company and make them its admin. */
export async function createCompany(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(companySchema, formData);
  if (!parsed.ok) return { error: parsed.error };
  const { data } = parsed;

  const supabase = await createSupabaseServerClient();
  const { error: rpcError } = await supabase.rpc("bootstrap_company", {
    company_name: data.companyName,
    full_name: data.fullName,
  });
  // Already in a company (double submit, or a second tab): carry on.
  if (rpcError && !rpcError.message.includes("already belongs")) {
    return { error: `Could not create the company: ${rpcError.message}` };
  }
  redirect("/wells");
}
