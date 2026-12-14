import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isProtectedPath, safeNextPath } from "@/lib/auth/redirects";
import { env, isSupabaseConfigured } from "@/lib/env";

/**
 * Runs before every page request. It refreshes the Supabase session cookie
 * (Server Components cannot write cookies) and does an optimistic redirect:
 * signed-out users away from app pages, signed-in users away from /login.
 * It is not the security boundary: pages check the user again, and Postgres
 * RLS decides what data anyone can see.
 */
export async function proxy(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    // Demo-only copy: app pages can't work, so send them to /login, which explains.
    return isProtectedPath(request.nextUrl.pathname)
      ? NextResponse.redirect(new URL("/login", request.url))
      : NextResponse.next();
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(env.supabaseUrl(), env.supabasePublishableKey(), {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Verifies the JWT and refreshes an expired session. Nothing may run
  // between createServerClient and this call, or users get signed out at random.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const { pathname, search } = request.nextUrl;

  const redirectTo = (path: string) => {
    const redirect = NextResponse.redirect(new URL(path, request.url));
    // Keep any refreshed session cookies on the redirect.
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  };

  if (!signedIn && isProtectedPath(pathname)) {
    return redirectTo(`/login?next=${encodeURIComponent(pathname + search)}`);
  }
  if (signedIn && pathname === "/login") {
    return redirectTo(safeNextPath(request.nextUrl.searchParams.get("next")));
  }
  return response;
}

export const config = {
  // Skip static files, images, the public demo and its API: they never need a session.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|demo|api/v1/demo|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
