import type { Metadata } from "next";
import Link from "next/link";
import { LogoMark } from "@/components/app/Icons";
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
    <>
      <header className="bg-ink text-white">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <LogoMark />
            <span className="text-[17px] font-bold tracking-tight">Spudlog</span>
          </Link>
          <p className="text-sm text-ink-muted">
            Demo data: a fictional land well ·{" "}
            <Link href="/demo/costs" className="text-white underline-offset-2 hover:underline">Its costs</Link> ·{" "}
            <Link href="/demo/tubulars" className="text-white underline-offset-2 hover:underline">Pipe and tally</Link> ·{" "}
            <Link href="/" className="text-white underline-offset-2 hover:underline">Back to Spudlog</Link>
          </p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl px-4 py-6 md:px-8 md:py-8">
        <WellDashboard data={demoWell()} reportHref={(date) => `/demo/reports/${date}`} />
      </main>
    </>
  );
}
