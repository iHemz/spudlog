import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PrintButton } from "@/components/reports/PrintButton";
import { TallySheet } from "@/components/tubulars/TallySheet";
import { requireMember } from "@/lib/auth/session";
import { loadWell } from "@/lib/wells/queries";
import { listItems, listTallies } from "@/lib/wells/tubulars";
import { TableSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Tally sheet" };

/** `?id=<tally>`: the saved tally as a printable sheet. */
export default function TallyPrintPage({
  params,
  searchParams,
}: PageProps<"/wells/[id]/tally/print">) {
  return (
    <Suspense fallback={<TableSkeleton label="Loading…" title rows={10} cols={5} />}>
      <Sheet params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Sheet({
  params,
  searchParams,
}: PageProps<"/wells/[id]/tally/print">) {
  const member = await requireMember();
  const { id } = await params;
  const { id: tallyId } = await searchParams;
  const [data, tallies, items] = await Promise.all([
    loadWell(id),
    listTallies(id),
    listItems(),
  ]);
  const tally = tallies.find((t) => t.id === tallyId);
  if (!data || !tally) notFound();
  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href={`/wells/${id}/tally?id=${tally.id}`}
          className="text-sm text-slate-500 underline"
        >
          Back to the tally
        </Link>
        <div className="flex gap-2">
          <a
            href={`/api/v1/wells/${id}/tallies/${tally.id}/export`}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50"
          >
            Excel
          </a>
          <PrintButton />
        </div>
      </div>
      <TallySheet
        tally={tally}
        items={items}
        wellName={data.well.name}
        companyName={member.company.name}
      />
    </div>
  );
}
