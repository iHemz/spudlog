import type { Metadata } from "next";
import { Suspense } from "react";
import { ItemCatalogue } from "@/components/tubulars/ItemCatalogue";
import { TubularsNav } from "@/components/tubulars/TubularsNav";
import { canWriteTubulars } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/session";
import { listItems } from "@/lib/wells/tubulars";
import { TableSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Pipe catalogue" };

export default function CataloguePage() {
  return (
    <>
      <TubularsNav current="/catalogue" />
      <h1 className="mb-1 text-2xl font-semibold">Pipe catalogue</h1>
      <p className="mb-4 text-sm text-slate-500">
        One standard name for each kind of casing, tubing, pup, crossover and
        accessory. Stock, tallies and well needs all use these names.
      </p>
      <Suspense
        fallback={<TableSkeleton label="Loading the catalogue…" rows={8} cols={6} />}
      >
        <Catalogue />
      </Suspense>
    </>
  );
}

async function Catalogue() {
  const [member, items] = await Promise.all([requireMember(), listItems()]);
  return (
    <ItemCatalogue items={items} canEdit={canWriteTubulars(member.role)} />
  );
}
