import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/**
 * One tiny query as a signed-out visitor, so the database counts as in use.
 * (Supabase's free tier pauses a project after 7 days without activity.)
 * The nil UUID matches no invitation, so nothing is read.
 */
export async function pingDatabase(): Promise<{ ok: true; ms: number } | { ok: false; error: string }> {
  const started = Date.now();
  const db = createClient(env.supabaseUrl(), env.supabasePublishableKey(), { auth: { persistSession: false } });
  const { error } = await db.rpc("invitation_preview", { invite_token: "00000000-0000-0000-0000-000000000000" });
  return error ? { ok: false, error: error.message } : { ok: true, ms: Date.now() - started };
}
