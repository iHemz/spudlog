"use client";

import { useActionState } from "react";
import { acceptInvitation } from "@/app/join/actions";
import { Alert } from "@/components/auth/LoginForm";
import type { FormState } from "@/lib/auth/forms";

export function JoinForm({ token, companyName, compact = false }: { token: string; companyName: string; compact?: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(acceptInvitation, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      {!compact && (
        <label className="block text-sm">
          <span className="font-medium text-slate-700">Your name</span>
          <input
            name="fullName"
            maxLength={120}
            autoComplete="name"
            className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200"
          />
        </label>
      )}
      {state.error && <Alert kind="error">{state.error}</Alert>}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-md bg-orange-600 px-4 py-2.5 font-medium text-white hover:bg-orange-700 disabled:opacity-60"
      >
        {pending ? "Joining…" : `Join ${companyName}`}
      </button>
    </form>
  );
}
