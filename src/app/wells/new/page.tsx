import { canWriteDrilling } from "@/lib/auth/roles";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NewWellForm } from "@/components/wells/NewWellForm";
import { requireMember } from "@/lib/auth/session";
import { FormSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "New well" };

export default function NewWellPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <p className="mb-2 text-sm">
        <Link href="/wells" className="text-slate-500 underline">Wells</Link>
      </p>
      <h1 className="mb-4 text-2xl font-semibold">New well</h1>
      <Suspense fallback={<FormSkeleton label="Loading…" sections={2} fields={6} />}>
        <NewWellGate />
      </Suspense>
    </div>
  );
}

async function NewWellGate() {
  const member = await requireMember();
  if (!canWriteDrilling(member.role)) {
    return <p className="text-sm text-slate-600">Viewers can&apos;t create wells. Ask an admin or engineer.</p>;
  }
  return <NewWellForm />;
}
