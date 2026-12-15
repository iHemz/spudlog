import { isRole, ROLE_LABELS } from "@/lib/auth/roles";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OnboardingForm } from "@/components/auth/OnboardingForm";
import { JoinForm } from "@/components/team/JoinForm";
import { requireUser } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Set up your company" };

export default function OnboardingPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold">Set up your company</h1>
        <p className="mt-2 mb-6 text-sm text-slate-500">
          You&apos;ll be its admin: you add wells and invite your team. Each company only ever sees
          its own wells.
        </p>
        <Suspense fallback={<div className="h-56" />}>
          <OnboardingGate />
        </Suspense>
      </div>
    </main>
  );
}

/** Reads the session, so it streams in behind the Suspense boundary. */
async function OnboardingGate() {
  const user = await requireUser();
  if (user.hasCompany) redirect("/wells");

  // Invited? Joining the team comes before starting a new company.
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("my_invitations");
  const invites = (data as { token: string; company_name: string; role: string }[] | null) ?? [];
  if (!invites.length) return <OnboardingForm />;

  return (
    <div className="space-y-6">
      {invites.map((i) => (
        <div key={i.token} className="rounded-lg border border-orange-200 bg-orange-50 p-4">
          <p className="mb-3 text-sm">
            <strong>{i.company_name}</strong> invited you as {isRole(i.role) ? ROLE_LABELS[i.role].withArticle : i.role}.
          </p>
          <JoinForm token={i.token} companyName={i.company_name} compact />
        </div>
      ))}
      <details className="text-sm">
        <summary className="cursor-pointer text-slate-500">Or start a separate company</summary>
        <div className="mt-4">
          <OnboardingForm />
        </div>
      </details>
    </div>
  );
}
