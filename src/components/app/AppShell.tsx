import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { requireMember } from "@/lib/auth/session";
import { LogoMark } from "./Icons";
import { CurrentNavLinks, NavLinks } from "./NavLinks";
import { OutboxStatus } from "./OutboxStatus";
import { SignOutButton } from "./SignOutButton";

const WIDTH = {
  narrow: "max-w-3xl",
  default: "max-w-5xl",
  wide: "max-w-7xl",
} as const;

/**
 * Frame of the signed-in app: a dark rail (a top bar on phones) beside the
 * page. The rail is static; the member details stream in.
 */
export function AppShell({ children, width = "default" }: { children: ReactNode; width?: keyof typeof WIDTH }) {
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <aside className="bg-ink text-white print:hidden md:sticky md:top-0 md:flex md:h-dvh md:w-[76px] md:flex-none md:flex-col lg:w-60">
        <div className="flex items-center justify-between gap-3 px-4 pt-3 md:flex-col md:items-stretch md:px-3 md:pt-5 lg:px-3.5">
          <Link href="/wells" className="flex items-center gap-2.5 md:justify-center lg:justify-start lg:px-2">
            <LogoMark />
            <span className="text-[17px] font-bold tracking-tight md:sr-only lg:not-sr-only">Spudlog</span>
          </Link>
          <div className="md:hidden">
            <Suspense fallback={null}>
              <MemberMenu compact />
            </Suspense>
          </div>
        </div>
        <nav aria-label="Main" className="overflow-x-auto px-3 py-2 md:mt-6 md:overflow-visible md:py-0 lg:px-3.5">
          <Suspense fallback={<NavLinks pathname={null} />}>
            <CurrentNavLinks />
          </Suspense>
        </nav>
        <div className="hidden md:mt-auto md:block md:px-3 md:pb-5 lg:px-3.5">
          <Suspense fallback={<span className="block h-10 animate-pulse rounded-lg bg-ink-raised" />}>
            <MemberMenu />
          </Suspense>
        </div>
      </aside>
      <main className="min-w-0 flex-1">
        <div className={`mx-auto w-full ${WIDTH[width]} px-4 py-6 md:px-8 md:py-8`}>{children}</div>
      </main>
    </div>
  );
}

async function MemberMenu({ compact = false }: { compact?: boolean }) {
  const member = await requireMember();
  const name = member.fullName || member.email;
  const initials =
    name
      .split(/[\s@.]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join("") || "?";

  if (compact) {
    return (
      <div className="flex items-center gap-2">
        <OutboxStatus userId={member.userId} surface="dark" />
        <SignOutButton compact />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <OutboxStatus userId={member.userId} surface="dark" />
      <div className="flex items-center gap-2.5 md:flex-col lg:flex-row">
        <span
          aria-hidden="true"
          className="flex size-9 flex-none items-center justify-center rounded-full bg-ink-line text-xs font-semibold"
        >
          {initials}
        </span>
        <span className="min-w-0 flex-1 text-sm md:sr-only lg:not-sr-only">
          <span className="block truncate font-semibold">{name}</span>
          <span className="block truncate text-xs text-ink-muted">
            {member.company.name} · {member.role}
          </span>
        </span>
        <SignOutButton compact />
      </div>
    </div>
  );
}
