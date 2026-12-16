import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TallyList } from "@/components/tubulars/TallyList";
import { canWriteTubulars } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { loadWell } from "@/lib/wells/queries";
import { listTallies } from "@/lib/wells/tubulars";
import { TableSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Tallies" };

export default function TalliesPage({
  params,
}: PageProps<"/wells/[id]/tallies">) {
  return (
    <Suspense fallback={<TableSkeleton label="Loading…" title rows={5} />}>
      <Tallies params={params} />
    </Suspense>
  );
}

async function Tallies({
  params,
}: {
  params: PageProps<"/wells/[id]/tallies">["params"];
}) {
  const member = await requireMember();
  const { id } = await params;
  const [data, tallies] = await Promise.all([loadWell(id), listTallies(id)]);
  if (!data) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <p className="mb-2 text-sm">
        <Link href={`/wells/${id}`} className="text-slate-500 underline">
          {data.well.name}
        </Link>
      </p>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Running tallies</h1>
        {canWriteTubulars(member.role) && (
          <Link
            href={`/wells/${id}/tally`}
            className="rounded-md bg-orange-600 px-3 py-2 text-sm font-medium text-white hover:bg-orange-700"
          >
            + New tally
          </Link>
        )}
      </div>
      <section
        aria-label="Tallies"
        className="rounded-lg border border-slate-200 bg-white"
      >
        <TallyList tallies={tallies} />
      </section>
    </div>
  );
}
