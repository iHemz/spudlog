"use client";

import { signOut } from "@/app/auth/actions";
import { SignOutIcon } from "./Icons";
import { clearCachedPages } from "./ServiceWorker";

/** Signs out and removes this device's saved copies of the company's pages. */
export function SignOutButton({ compact = false }: { compact?: boolean }) {
  return (
    <form action={async () => {
      await clearCachedPages().catch(() => undefined);
      await signOut();
    }}>
      {compact ? (
        <button
          type="submit"
          aria-label="Sign out"
          title="Sign out"
          className="flex size-11 items-center justify-center rounded-lg text-ink-muted hover:bg-ink-hover hover:text-white"
        >
          <SignOutIcon />
        </button>
      ) : (
        <button type="submit" className="rounded-md border border-slate-300 px-3 py-1.5 hover:bg-slate-50">
          Sign out
        </button>
      )}
    </form>
  );
}
