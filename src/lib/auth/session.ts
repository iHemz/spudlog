import "server-only";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import type { Role } from "./roles";

export type { Role };

export interface Member {
  userId: string;
  email: string;
  fullName: string;
  role: Role;
  company: { id: string; name: string };
}

export type MemberLookup =
  | { state: "signed-out" }
  | { state: "no-company"; userId: string }
  | { state: "member"; member: Member };

/**
 * Who is calling, without redirecting: for API routes, which answer 401
 * rather than sending a browser to /login. Re-checks the JWT on every call
 * rather than trusting the proxy.
 */
export async function findMember(): Promise<MemberLookup> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return { state: "signed-out" };

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("full_name, role, companies (id, name)")
    .eq("id", claims.sub)
    .maybeSingle();
  if (error) throw new Error(`Could not load your profile: ${error.message}`);
  if (!profile) return { state: "no-company", userId: claims.sub };

  const company = Array.isArray(profile.companies) ? profile.companies[0] : profile.companies;
  return {
    state: "member",
    member: {
      userId: claims.sub,
      email: typeof claims.email === "string" ? claims.email : "",
      fullName: profile.full_name,
      role: profile.role as Role,
      company: { id: company.id, name: company.name },
    },
  };
}

/**
 * The signed-in user and their company, for pages (data access layer).
 * Signed out → /login. Signed in without a company yet → /onboarding.
 */
export async function requireMember(): Promise<Member> {
  const found = await findMember();
  if (found.state === "signed-out") redirect("/login");
  if (found.state === "no-company") redirect("/onboarding");
  return found.member;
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
