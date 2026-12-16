import type { Metadata } from "next";
import Link from "next/link";
import { NeedsView } from "@/components/tubulars/NeedsView";
import { StockView } from "@/components/tubulars/StockView";
import { TallySheet } from "@/components/tubulars/TallySheet";
import { demoTubulars } from "@/lib/tubulars/demoTubulars";
import { stockLevels } from "@/lib/tubulars/stock";

export const metadata: Metadata = { title: "Demo pipe stock and tally" };

/** Public demo of the OCTG and tally manager. Built at build time: no login, no database. */
export default function DemoTubularsPage() {
  const d = demoTubulars();
  const levels = stockLevels(d.movements);
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6">
      <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 print:hidden">
        Demo data: a fictional yard and land well.{" "}
        <Link href="/demo" className="underline">
          Drilling dashboard
        </Link>{" "}
        ·{" "}
        <Link href="/demo/costs" className="underline">
          Costs
        </Link>{" "}
        ·{" "}
        <Link href="/" className="underline">
          Back to Spudlog
        </Link>
      </p>
      <h1 className="mb-1 text-2xl font-semibold">
        Pipe stock and running tally
      </h1>
      <p className="mb-6 text-sm text-slate-500">
        Every joint in the yard, at the well and with the inspection vendor,
        what {d.well.name} still needs, and its 9-5/8&quot; casing tally.
      </p>
      <div className="space-y-10">
        <section aria-labelledby="needs">
          <h2 id="needs" className="mb-3 text-xl font-semibold">
            Needs and shortages
          </h2>
          <NeedsView
            items={d.items}
            wells={d.wells}
            sections={d.sections}
            needs={d.needs}
            locations={d.locations}
            levels={levels}
            movements={d.movements}
            canEdit={false}
            exportHref="/api/v1/demo/tubulars/export"
          />
        </section>
        <section aria-labelledby="stock">
          <h2 id="stock" className="mb-3 text-xl font-semibold">
            Stock
          </h2>
          <StockView items={d.items} locations={d.locations} levels={levels} />
        </section>
        <section
          aria-labelledby="tally"
          className="rounded-lg border border-slate-200 bg-white p-4"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="tally" className="text-xl font-semibold">
              Running tally
            </h2>
            <a
              href="/api/v1/demo/tally/export"
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
            >
              Excel
            </a>
          </div>
          <TallySheet
            tally={d.tally}
            items={d.items}
            wellName={d.well.name}
            companyName="Demo Drilling Co."
          />
        </section>
      </div>
    </main>
  );
}
