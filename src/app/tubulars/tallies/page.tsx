import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { TallyList } from "@/components/tubulars/TallyList";
import { TubularsNav } from "@/components/tubulars/TubularsNav";
import { canWriteTubulars } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { listTallies, listWellNames } from "@/lib/wells/tubulars";
import { TableSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Running tallies" };

export default function AllTalliesPage() {
  return (
    <>
      <TubularsNav current="/tallies" />
      <h1 className="mb-1 text-2xl font-semibold">Running tallies</h1>
      <p className="mb-4 text-sm text-slate-500">
        Every well&apos;s casing and tubing tallies. Marking one as run takes
        its pipe off the well&apos;s stock.
      </p>
      <Suspense
        fallback={<TableSkeleton label="Loading tallies…" rows={5} cols={5} />}
      >
        <AllTallies />
      </Suspense>
    </>
  );
}

async function AllTallies() {
  const [member, tallies, wells] = await Promise.all([
    requireMember(),
    listTallies(),
    listWellNames(),
  ]);
  const canEdit = canWriteTubulars(member.role);
  return (
    <div className="space-y-4">
      <section
        aria-label="Tallies"
        className="rounded-lg border border-slate-200 bg-white"
      >
        <TallyList
          tallies={tallies}
          wellNames={new Map(wells.map((w) => [w.id, w.name]))}
        />
      </section>
      {canEdit && wells.length > 0 && (
        <section
          aria-label="Start a tally"
          className="rounded-lg border border-slate-200 bg-white p-4 text-sm"
        >
          <h2 className="mb-2 font-semibold">Start a tally</h2>
          <ul className="flex flex-wrap gap-2">
            {wells.map((w) => (
              <li key={w.id}>
                <Link
                  href={`/wells/${w.id}/tally`}
                  className="inline-block rounded-md border border-slate-300 px-3 py-1.5 hover:bg-slate-50"
                >
                  {w.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
