import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DailyReportView } from "@/components/reports/DailyReportView";
import { demoWell } from "@/lib/drilling/demoWell";
import { TableSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Demo daily report" };

/** The demo well's reports are built at deploy time, like /demo itself. */
export function generateStaticParams() {
  return demoWell().reports.map((r) => ({ date: r.reportDate }));
}

export default function DemoReportPage({ params }: PageProps<"/demo/reports/[date]">) {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6">
      <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 print:hidden">
        Demo data: a fictional land well. <Link href="/demo" className="underline">Back to the dashboard</Link>
      </p>
      <Suspense fallback={<TableSkeleton label="Loading report…" title stats={4} rows={8} />}>
        <DemoReport params={params} />
      </Suspense>
    </main>
  );
}

async function DemoReport({ params }: Pick<PageProps<"/demo/reports/[date]">, "params">) {
  const { date } = await params;
  const view = DailyReportView({ data: demoWell(), date, companyName: "Demo Drilling Co.", base: "/demo/reports" });
  if (!view) notFound();
  return view;
}
