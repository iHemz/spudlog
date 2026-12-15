import { isRole, ROLE_LABELS } from "@/lib/auth/roles";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { SignOutButton } from "@/components/app/SignOutButton";
import { JoinForm } from "@/components/team/JoinForm";
import { formatDate } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Join your team" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Where an invitation link lands, signed in or not. */
export default function JoinPage({ params }: PageProps<"/join/[token]">) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <p className="text-sm font-semibold uppercase tracking-widest text-orange-600">Spudlog</p>
        <Suspense fallback={<div className="h-56" />}>
          <Join params={params} />
        </Suspense>
      </div>
    </main>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h1 className="mt-2 text-2xl font-semibold">{title}</h1>
      <div className="mt-3 space-y-4 text-sm text-slate-600">{children}</div>
    </>
  );
}

function Expired() {
  return (
    <Panel title="This link has expired">
      <p>The invitation was already used, cancelled, or is more than 14 days old. Ask your admin for a new link.</p>
      <Link href="/login" className="inline-block underline">Sign in</Link>
    </Panel>
  );
}

async function Join({ params }: Pick<PageProps<"/join/[token]">, "params">) {
  const { token } = await params;
  if (!UUID.test(token)) return <Expired />;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("invitation_preview", { invite_token: token });
  const invite = (data as { company_name: string; email: string; role: string; expires_at: string }[] | null)?.[0];
  if (!invite) return <Expired />;

  const { data: auth } = await supabase.auth.getClaims();
  const claims = auth?.claims;
  const intro = (
    <p>
      You&apos;re invited to <strong className="text-slate-900">{invite.company_name}</strong> as{" "}
      {isRole(invite.role) ? ROLE_LABELS[invite.role].withArticle : invite.role}, as <strong className="text-slate-900">{invite.email}</strong>.
      The link works until {formatDate(invite.expires_at.slice(0, 10))}.
    </p>
  );

  if (!claims?.sub) {
    const next = encodeURIComponent(`/join/${token}`);
    return (
      <Panel title={`Join ${invite.company_name}`}>
        {intro}
        <p>Create an account with that email, or sign in if you have one. You&apos;ll come back here to join.</p>
        <Link
          href={`/login?next=${next}`}
          className="block rounded-md bg-orange-600 px-4 py-2.5 text-center font-medium text-white hover:bg-orange-700"
        >
          Sign in or create an account
        </Link>
      </Panel>
    );
  }

  const email = typeof claims.email === "string" ? claims.email.toLowerCase() : "";
  if (email !== invite.email) {
    return (
      <Panel title="Different account">
        {intro}
        <p>
          You&apos;re signed in as <strong className="text-slate-900">{email || "another account"}</strong>. Sign out, then
          open this link again and sign in as {invite.email}.
        </p>
        <SignOutButton />
      </Panel>
    );
  }

  const { data: profile } = await supabase.from("profiles").select("id").eq("id", claims.sub).maybeSingle();
  if (profile) {
    return (
      <Panel title="You're already in a company">
        {intro}
        <p>Each account belongs to one company. Ask your current admin to remove you, then open this link again.</p>
        <Link href="/wells" className="inline-block underline">Go to your wells</Link>
      </Panel>
    );
  }

  return (
    <Panel title={`Join ${invite.company_name}`}>
      {intro}
      <JoinForm token={token} companyName={invite.company_name} />
    </Panel>
  );
}
