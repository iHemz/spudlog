import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TallyBuilder } from "@/components/tubulars/TallyBuilder";
import { canWriteTubulars } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { formatInches } from "@/lib/format";
import { stockLevels } from "@/lib/tubulars/stock";
import { loadWell } from "@/lib/wells/queries";
import {
  listItems,
  listMovements,
  listTallies,
  wellLocationId,
} from "@/lib/wells/tubulars";
import { TableSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Running tally" };

/** New tally, or `?id=<uuid>` to open one. Works offline from the device's copy. */
export default function TallyPage({
  params,
  searchParams,
}: PageProps<"/wells/[id]/tally">) {
  return (
    <Suspense fallback={<TableSkeleton label="Loading…" title rows={8} cols={5} />}>
      <Tally params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Tally({ params, searchParams }: PageProps<"/wells/[id]/tally">) {
  const member = await requireMember();
  const { id } = await params;
  const { id: tallyId } = await searchParams;
  const [data, items, movements, tallies, locationId] = await Promise.all([
    loadWell(id),
    listItems(),
    listMovements(),
    listTallies(id),
    wellLocationId(id),
  ]);
  if (!data) notFound();
  const initial =
    typeof tallyId === "string"
      ? (tallies.find((t) => t.id === tallyId) ?? null)
      : null;

  return (
    <div className="mx-auto max-w-3xl">
      <p className="mb-2 text-sm">
        <Link href={`/wells/${id}`} className="text-slate-500 underline">
          {data.well.name}
        </Link>{" "}
        ·{" "}
        <Link
          href={`/wells/${id}/tallies`}
          className="text-slate-500 underline"
        >
          Tallies
        </Link>
      </p>
      <h1 className="mb-4 text-2xl font-semibold">
        {initial ? initial.stringName : "Running tally"}
      </h1>
      <TallyBuilder
        userId={member.userId}
        well={{ id, name: data.well.name }}
        sections={data.sections.map((s) => ({
          id: s.id,
          label: `${formatInches(s.sizeIn)} hole (${s.plannedStartFt}–${s.plannedEndFt} ft)`,
          endFt: s.plannedEndFt,
          casingIn: s.casingSizeIn,
          casingLabel: s.casingSizeIn ? formatInches(s.casingSizeIn) : null,
        }))}
        items={items}
        wellStock={
          locationId
            ? stockLevels(movements).filter((l) => l.locationId === locationId)
            : []
        }
        initial={initial}
        canEdit={canWriteTubulars(member.role)}
      />
    </div>
  );
}
