"use client";

import { useActionState } from "react";
import { inviteMember } from "@/app/team/actions";
import { Alert } from "@/components/auth/LoginForm";
import type { FormState } from "@/lib/auth/forms";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { CopyLink } from "./CopyLink";

const input =
  "mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200";

export function InviteForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(inviteMember, {});
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
        <label className="block text-sm">
          <span className="font-medium text-slate-700">Their email</span>
          <input name="email" type="email" required autoComplete="off" defaultValue={state.email} key={state.email} className={input} />
        </label>
        <label className="block text-sm">
          <span className="font-medium text-slate-700">Role</span>
          <select name="role" defaultValue="engineer" className={input}>
            {(["engineer", "cost", "materials", "viewer", "admin"] as const).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r].name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-orange-600 px-4 py-2.5 font-medium text-white hover:bg-orange-700 disabled:opacity-60"
        >
          {pending ? "Creating…" : "Create invitation"}
        </button>
      </div>
      <p className="text-xs text-slate-500">
        Engineers file reports, set up wells and record costs. Cost controllers manage AFEs, contracts and costs, and
        read the drilling data. Viewers read everything. Admins also manage the team.
      </p>
      {state.error && <Alert kind="error">{state.error}</Alert>}
      {state.message && (
        <Alert kind="info">
          <p className="mb-2">{state.message}</p>
          {state.link && <CopyLink url={state.link} />}
        </Alert>
      )}
    </form>
  );
}
