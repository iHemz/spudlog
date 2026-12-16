import type { Metadata } from "next";
import { Suspense } from "react";
import { MovementsView } from "@/components/tubulars/MovementsView";
import { TubularsNav } from "@/components/tubulars/TubularsNav";
import { canWriteTubulars } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { locationChoices, stockLevels } from "@/lib/tubulars/stock";
import {
  listItems,
  listLocations,
  listMovements,
  listWellNames,
} from "@/lib/wells/tubulars";
import { TableSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Pipe movements" };

export default function MovementsPage() {
  return (
    <>
      <TubularsNav current="/movements" />
      <h1 className="mb-1 text-2xl font-semibold">Pipe movements</h1>
      <p className="mb-4 text-sm text-slate-500">
        Receive, transfer, return or reject pipe. Stock is the sum of these.
      </p>
      <Suspense
        fallback={<TableSkeleton label="Loading movements…" rows={8} cols={6} />}
      >
        <Movements />
      </Suspense>
    </>
  );
}

async function Movements() {
  const [member, items, locations, wells, movements] = await Promise.all([
    requireMember(),
    listItems(),
    listLocations(),
    listWellNames(),
    listMovements(),
  ]);
  return (
    <MovementsView
      items={items}
      choices={locationChoices(locations, wells)}
      locations={locations}
      movements={movements}
      levels={stockLevels(movements)}
      canEdit={canWriteTubulars(member.role)}
    />
  );
}
