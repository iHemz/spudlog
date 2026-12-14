"use client";

import { signOut } from "@/app/auth/actions";
import { clearCachedPages } from "./ServiceWorker";

/** Signs out and removes this device's saved copies of the company's pages. */
export function SignOutButton() {
  return (
    <form action={async () => {
      await clearCachedPages().catch(() => undefined);
      await signOut();
    }}>
      <button type="submit" className="rounded-md border border-slate-300 px-3 py-1.5 hover:bg-slate-50">
        Sign out
      </button>
    </form>
  );
}
