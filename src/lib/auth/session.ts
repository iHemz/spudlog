import "server-only";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type Role = "admin" | "engineer" | "viewer";

export interface Member {
  userId: string;
  email: string;
  fullName: string;
  role: Role;
  company: { id: string; name: string };
}

/**
 * The signed-in user and their company. The one place pages get the session
 * (data access layer): it re-checks the JWT on every call rather than
 * trusting the proxy, and returns only what pages need.
 *
 * Signed out → /login. Signed in without a company yet → /onboarding.
 */
export async function requireMember(): Promise<Member> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("full_name, role, companies (id, name)")
    .eq("id", claims.sub)
    .maybeSingle();
  if (error) throw new Error(`Could not load your profile: ${error.message}`);
  if (!profile) redirect("/onboarding");

  const company = Array.isArray(profile.companies) ? profile.companies[0] : profile.companies;
  return {
    userId: claims.sub,
    email: typeof claims.email === "string" ? claims.email : "",
    fullName: profile.full_name,
    role: profile.role as Role,
    company: { id: company.id, name: company.name },
  };
}

/** For /onboarding: signed in, whether or not a company exists yet. */
export async function requireUser(): Promise<{ userId: string; email: string; hasCompany: boolean }> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");
  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", claims.sub)
    .maybeSingle();
  return {
    userId: claims.sub,
    email: typeof claims.email === "string" ? claims.email : "",
    hasCompany: Boolean(profile),
  };
}
