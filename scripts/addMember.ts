/**
 * Adds a signed-up user to an existing company. Admins normally invite from the
 * Team page; this is for someone who signed up without the link.
 *
 *   pnpm db:add-member colleague@example.com admin@example.com [engineer|viewer|admin]
 *
 * The colleague signs up first and stops at "Set up your company". They join
 * the company of the second address (an existing member) with the given role
 * (default engineer). If they had already created a company of their own,
 * that company is left empty; delete it in the dashboard if you like.
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY, like the seed script.
 */
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}

const [email, memberEmail, role = "engineer"] = process.argv.slice(2);
if (!email || !memberEmail || !["admin", "engineer", "viewer"].includes(role)) {
  console.error("Usage: pnpm db:add-member <new user's email> <existing member's email> [engineer|viewer|admin]");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local or .env");
  process.exit(1);
}
const db = createClient(url, serviceKey, { auth: { persistSession: false } });

async function userId(address: string): Promise<string> {
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    const user = data.users.find((u) => u.email?.toLowerCase() === address.toLowerCase());
    if (user) return user.id;
    if (data.users.length < 200) throw new Error(`No user has signed up as ${address}.`);
  }
}

async function main() {
  const [newId, memberId] = await Promise.all([userId(email), userId(memberEmail)]);
  const { data: member, error } = await db
    .from("profiles")
    .select("company_id, companies (name)")
    .eq("id", memberId)
    .single();
  if (error || !member) throw new Error(`${memberEmail} doesn't belong to a company yet.`);

  const { error: upsertError } = await db
    .from("profiles")
    .upsert({ id: newId, company_id: member.company_id, role });
  if (upsertError) throw new Error(upsertError.message);
  const company = Array.isArray(member.companies) ? member.companies[0] : member.companies;
  console.log(`${email} is now ${role} in ${company?.name ?? member.company_id}.`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
