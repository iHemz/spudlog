import type { Metadata } from "next";
import { Suspense } from "react";
import { StockView } from "@/components/tubulars/StockView";
import { TubularsNav } from "@/components/tubulars/TubularsNav";
import { requireMember } from "@/lib/auth/session";
import { stockLevels } from "@/lib/tubulars/stock";
import { listItems, listLocations, listMovements } from "@/lib/wells/tubulars";
import { TableSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Pipe stock" };

export default function StockPage() {
  return (
    <>
      <TubularsNav current="" />
      <h1 className="mb-1 text-2xl font-semibold">Pipe stock</h1>
      <p className="mb-4 text-sm text-slate-500">
        Joints and length of each item in the yards, at each well and with
        vendors, from every movement recorded.
      </p>
      <Suspense
        fallback={<TableSkeleton label="Counting stock…" rows={8} cols={6} />}
      >
        <Stock />
      </Suspense>
    </>
  );
}

async function Stock() {
  await requireMember();
  const [items, locations, movements] = await Promise.all([
    listItems(),
    listLocations(),
    listMovements(),
  ]);
  return (
    <StockView
      items={items}
      locations={locations}
      levels={stockLevels(movements)}
      links={{ movements: "/tubulars/movements", import: "/tubulars/import" }}
    />
  );
}
