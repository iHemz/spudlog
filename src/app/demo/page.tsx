import type { Metadata } from "next";
import Link from "next/link";
import { WellDashboard } from "@/components/dashboard/WellDashboard";
import { demoWell } from "@/lib/drilling/demoWell";

export const metadata: Metadata = { title: "Demo well" };

/**
 * Public demo: the dashboard over a fictional well, computed at build time.
 * Needs no login and no database, so the pitch link works even if the free
 * database is paused.
 */
export default function DemoPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6">
      <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
        Demo data: a fictional land well. <Link href="/demo/costs" className="underline">Its costs</Link> ·{" "}
        <Link href="/demo/tubulars" className="underline">Pipe and tally</Link> ·{" "}
        <Link href="/" className="underline">Back to Spudlog</Link>
      </p>
      <WellDashboard data={demoWell()} reportHref={(date) => `/demo/reports/${date}`} />
    </main>
  );
}
