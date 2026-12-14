import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/redirects";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Where links in auth emails land (sign-up confirmation, magic link). Handles
 * both shapes Supabase sends: ?code= (PKCE, the default for @supabase/ssr)
 * and ?token_hash=&type= (custom email templates). Signs the user in, then
 * sends them on to ?next=.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safeNextPath(params.get("next"));
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;

  const supabase = await createSupabaseServerClient();
  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
  }

  // next is a validated same-site path, so this URL stays on this site.
  return NextResponse.redirect(new URL(ok ? next : "/login?error=link", request.url));
}
