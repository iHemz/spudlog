import type { Metadata } from "next";
import { Suspense } from "react";
import { CopyLink } from "@/components/team/CopyLink";
import { InviteForm } from "@/components/team/InviteForm";
import { MemberControls, RevokeButton } from "@/components/team/MemberControls";
import { siteOrigin } from "@/lib/auth/origin";
import { requireMember } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { TableSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Team" };

export default function TeamPage() {
  return (
    <Suspense fallback={<TableSkeleton label="Loading team…" title rows={4} cols={3} />}>
      <Team />
    </Suspense>
  );
}

type MemberRow = { id: string; full_name: string; role: string; email: string };
type InviteRow = { id: string; email: string; role: string; token: string; expires_at: string };

async function Team() {
  const member = await requireMember();
  const supabase = await createSupabaseServerClient();
  const isAdmin = member.role === "admin";

  const { data: members, error } = await supabase.rpc("company_members");
  if (error) throw new Error(`Could not load the team: ${error.message}`);
  const { data: invites } = isAdmin
    ? await supabase
        .from("invitations")
        .select("id, email, role, token, expires_at")
        .is("accepted_at", null)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
    : { data: [] };
  const origin = await siteOrigin();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{member.company.name} team</h1>

      {isAdmin && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="mb-3 font-semibold">Invite someone</h2>
          <InviteForm />
        </section>
      )}

      <section className="rounded-lg border border-slate-200 bg-white">
        <h2 className="border-b border-slate-100 px-4 py-3 font-semibold">Members</h2>
        <ul className="divide-y divide-slate-100">
          {(members as MemberRow[]).map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <div>
                <p className="font-medium">
                  {m.full_name || m.email}
                  {m.id === member.userId && <span className="text-slate-500"> (you)</span>}
                </p>
                <p className="text-slate-500">
                  {m.full_name ? `${m.email} · ` : ""}
                  {m.role}
                </p>
              </div>
              {isAdmin && m.id !== member.userId && <MemberControls id={m.id} name={m.full_name || m.email} role={m.role} />}
            </li>
          ))}
        </ul>
      </section>

      {isAdmin && (invites as InviteRow[] | null)?.length ? (
        <section className="rounded-lg border border-slate-200 bg-white">
          <h2 className="border-b border-slate-100 px-4 py-3 font-semibold">Waiting to join</h2>
          <ul className="divide-y divide-slate-100">
            {(invites as InviteRow[]).map((i) => (
              <li key={i.id} className="space-y-2 px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p>
                    <span className="font-medium">{i.email}</span>{" "}
                    <span className="text-slate-500">· {i.role} · link works until {formatDate(i.expires_at.slice(0, 10))}</span>
                  </p>
                  <RevokeButton id={i.id} email={i.email} />
                </div>
                <CopyLink url={`${origin}/join/${i.token}`} label={`Invitation link for ${i.email}`} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
