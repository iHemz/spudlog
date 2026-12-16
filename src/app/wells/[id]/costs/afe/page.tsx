import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AfeForm } from "@/components/costs/AfeForm";
import { canWriteCosts } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { loadAfe } from "@/lib/wells/costs";
import { loadWell } from "@/lib/wells/queries";
import { FormSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "AFE setup" };

export default function AfeSetupPage({ params }: PageProps<"/wells/[id]/costs/afe">) {
  return (
    <Suspense fallback={<FormSkeleton label="Loading AFE…" title tabs sections={2} fields={6} />}>
      <AfeSetup params={params} />
    </Suspense>
  );
}

async function AfeSetup({ params }: Pick<PageProps<"/wells/[id]/costs/afe">, "params">) {
  const member = await requireMember();
  const { id } = await params;
  const [well, afe] = await Promise.all([loadWell(id), loadAfe(id)]);
  if (!well) notFound();

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href={`/wells/${id}/costs`} className="text-slate-500 underline">
          {well.well.name} costs
        </Link>
      </p>
      <h1 className="mb-1 text-2xl font-semibold">AFE setup</h1>
      <p className="mb-6 text-sm text-slate-500">
        The approved budget by cost bucket, and by hole section where the AFE splits it. Amounts in naira or dollars.
      </p>
      {canWriteCosts(member.role) ? (
        <AfeForm wellId={id} sections={well.sections} initial={afe} />
      ) : (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">Viewers can read the AFE but not change it.</p>
      )}
    </>
  );
}
