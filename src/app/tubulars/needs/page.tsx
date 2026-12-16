import type { Metadata } from "next";
import { Suspense } from "react";
import { NeedsView } from "@/components/tubulars/NeedsView";
import { TubularsNav } from "@/components/tubulars/TubularsNav";
import { canWriteTubulars } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { stockLevels } from "@/lib/tubulars/stock";
import {
  listItems,
  listLocations,
  listMovements,
  listNeeds,
  listSections,
  listWellNames,
} from "@/lib/wells/tubulars";
import { TableSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Pipe needs" };

export default function NeedsPage() {
  return (
    <>
      <div className="print:hidden">
        <TubularsNav current="/needs" />
      </div>
      <h1 className="mb-1 text-2xl font-semibold">Pipe needs and shortages</h1>
      <p className="mb-4 text-sm text-slate-500">
        What each well needs, against what is at the well, what has been run and
        what the yards hold.
      </p>
      <Suspense
        fallback={<TableSkeleton label="Loading needs…" rows={6} cols={6} />}
      >
        <Needs />
      </Suspense>
    </>
  );
}

async function Needs() {
  const [member, items, wells, sections, needs, locations, movements] =
    await Promise.all([
      requireMember(),
      listItems(),
      listWellNames(),
      listSections(),
      listNeeds(),
      listLocations(),
      listMovements(),
    ]);
  return (
    <NeedsView
      items={items}
      wells={wells}
      sections={sections}
      needs={needs}
      locations={locations}
      levels={stockLevels(movements)}
      movements={movements}
      canEdit={canWriteTubulars(member.role)}
      exportHref="/api/v1/tubulars/export"
    />
  );
}
