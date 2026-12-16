import type { Metadata } from "next";
import { Suspense } from "react";
import { StockImportView } from "@/components/tubulars/StockImportView";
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
import { FormSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Import a stock sheet" };

export default function ImportPage() {
  return (
    <>
      <TubularsNav current="/import" />
      <h1 className="mb-4 text-2xl font-semibold">Import a stock sheet</h1>
      <Suspense fallback={<FormSkeleton label="Loading…" sections={1} fields={3} />}>
        <Import />
      </Suspense>
    </>
  );
}

async function Import() {
  const [member, items, locations, wells, movements] = await Promise.all([
    requireMember(),
    listItems(),
    listLocations(),
    listWellNames(),
    listMovements(),
  ]);
  return (
    <StockImportView
      items={items}
      locations={locations}
      choices={locationChoices(locations, wells)}
      wells={wells}
      levels={stockLevels(movements)}
      canEdit={canWriteTubulars(member.role)}
    />
  );
}
