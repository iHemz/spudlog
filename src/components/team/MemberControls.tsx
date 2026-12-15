"use client";

import { useState, useTransition } from "react";
import { changeRole, removeMember, revokeInvitation } from "@/app/team/actions";
import { ROLE_LABELS } from "@/lib/auth/roles";

/** Role picker and Remove for one colleague (never shown on the admin's own row). */
export function MemberControls({ id, name, role }: { id: string; name: string; role: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <select
        aria-label={`Role for ${name}`}
        defaultValue={role}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value;
          start(async () => setError((await changeRole(id, next)).error ?? null));
        }}
        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
      >
        {(["engineer", "cost", "materials", "viewer", "admin"] as const).map((r) => (
          <option key={r} value={r}>
            {ROLE_LABELS[r].name}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(`Remove ${name} from the company? They keep their account but lose access to its wells.`)) return;
          start(async () => setError((await removeMember(id)).error ?? null));
        }}
        className="text-sm text-slate-500 underline hover:text-red-700"
      >
        Remove
      </button>
      {error && <p className="w-full text-right text-xs text-red-700">{error}</p>}
    </div>
  );
}

export function RevokeButton({ id, email }: { id: string; email: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (window.confirm(`Cancel the invitation for ${email}? The link stops working.`)) start(() => revokeInvitation(id));
      }}
      className="text-sm text-slate-500 underline hover:text-red-700"
    >
      Cancel invitation
    </button>
  );
}
