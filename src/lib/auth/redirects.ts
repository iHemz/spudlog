/** Routes that need a signed-in user. Everything else (home, /demo, /login) is public. */
export const PROTECTED_PREFIXES = ["/wells", "/onboarding", "/team", "/tubulars"] as const;

export const HOME_AFTER_SIGN_IN = "/wells";

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * The page to return to after signing in, from an untrusted ?next= value.
 * Only same-site paths are allowed, so a crafted link cannot bounce the user
 * to another site after login (open redirect).
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return HOME_AFTER_SIGN_IN;
  }
  return next;
}
