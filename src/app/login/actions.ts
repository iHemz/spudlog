"use server";

import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/auth/redirects";
import { magicLinkSchema, parseForm, signInSchema, signUpSchema, type FormState } from "@/lib/auth/forms";
import { siteOrigin } from "@/lib/auth/origin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const OFFLINE = "Couldn't reach the sign-in service. Check your connection and try again.";

/** No response, or the auth server failed: not the user's fault, so say so. */
const isConnectionProblem = (e: { name?: string; status?: number }) =>
  e.name === "AuthRetryableFetchError" || !e.status || e.status >= 500;

const confirmUrl = async (next: string) =>
  `${await siteOrigin()}/auth/confirm?next=${encodeURIComponent(next)}`;

export async function signIn(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(signInSchema, formData);
  if (!parsed.ok) return { error: parsed.error };
  const { data } = parsed;

  const supabase = await createSupabaseServerClient();
  const { error: authError } = await supabase.auth.signInWithPassword(data);
  if (authError) {
    if (isConnectionProblem(authError)) return { error: OFFLINE };
    return {
      error:
        authError.code === "email_not_confirmed"
          ? "Confirm your email first: open the link we sent you."
          : "That email and password don't match. Try again, or email yourself a sign-in link.",
    };
  }
  redirect(safeNextPath(formData.get("next")?.toString()));
}

export async function signUp(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(signUpSchema, formData);
  if (!parsed.ok) return { error: parsed.error };
  const { data } = parsed;

  const supabase = await createSupabaseServerClient();
  const { data: result, error: authError } = await supabase.auth.signUp({
    ...data,
    options: { emailRedirectTo: await confirmUrl("/onboarding") },
  });
  if (authError) {
    if (isConnectionProblem(authError)) return { error: OFFLINE };
    return {
      error:
        authError.code === "weak_password"
          ? "Choose a stronger password."
          : `Could not create the account: ${authError.message}`,
    };
  }
  // With email confirmation off, Supabase signs the user in at once.
  if (result.session) redirect("/onboarding");
  return { message: `Check ${data.email} for a link to confirm your account.` };
}

export async function sendMagicLink(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm(magicLinkSchema, formData);
  if (!parsed.ok) return { error: parsed.error };
  const { data } = parsed;

  const supabase = await createSupabaseServerClient();
  const { error: authError } = await supabase.auth.signInWithOtp({
    email: data.email,
    options: {
      shouldCreateUser: false, // a sign-in fallback, not a way to sign up
      emailRedirectTo: await confirmUrl(safeNextPath(formData.get("next")?.toString())),
    },
  });
  if (authError && isConnectionProblem(authError)) return { error: OFFLINE };
  if (authError?.status === 429) {
    return { error: "Too many emails sent. Wait a minute and try again." };
  }
  // Same answer whether or not the account exists, so the form can't be
  // used to find out who has an account.
  return { message: `If ${data.email} has an account, a sign-in link is on its way.` };
}
