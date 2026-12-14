import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OnboardingForm } from "@/components/auth/OnboardingForm";
import { requireUser } from "@/lib/auth/session";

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
  return <OnboardingForm />;
}
