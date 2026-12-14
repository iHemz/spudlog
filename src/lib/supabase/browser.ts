import { createBrowserClient } from "@supabase/ssr";
import { env } from "@/lib/env";

/** Supabase client for Client Components. RLS scopes every query to the user's company. */
export function createSupabaseBrowserClient() {
  return createBrowserClient(env.supabaseUrl(), env.supabasePublishableKey());
}
