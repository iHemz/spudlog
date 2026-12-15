import Link from "next/link";
import { Suspense } from "react";
import { requireMember } from "@/lib/auth/session";
import { OutboxStatus } from "./OutboxStatus";
import { SignOutButton } from "./SignOutButton";

/** Top bar of the signed-in app. The member details stream in; the bar itself is static. */
export function AppHeader() {
  return (
    <header className="border-b border-slate-200 bg-white print:hidden">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/wells" className="text-sm font-semibold uppercase tracking-widest text-orange-600">
          Spudlog
        </Link>
        <Suspense fallback={<span className="h-5 w-40 animate-pulse rounded bg-slate-100" />}>
          <MemberMenu />
        </Suspense>
      </div>
    </header>
  );
}

async function MemberMenu() {
  const member = await requireMember();
  return (
    <div className="flex items-center gap-3 text-sm">
      <OutboxStatus userId={member.userId} />
      <Link href="/tubulars" className="text-slate-600 underline-offset-2 hover:underline">
        Tubulars
      </Link>
      <Link href="/team" className="text-slate-600 underline-offset-2 hover:underline">
        Team
      </Link>
      <span className="hidden text-right sm:block">
        <span className="block font-medium">{member.company.name}</span>
        <span className="block text-xs text-slate-500">
          {member.fullName || member.email} · {member.role}
        </span>
      </span>
      <SignOutButton />
    </div>
  );
}
