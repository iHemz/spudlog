import { canWriteDrilling } from "@/lib/auth/roles";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ReportForm } from "@/components/reports/ReportForm";
import { requireMember } from "@/lib/auth/session";
import {
  nextReportDefaults,
  reportClockToTimestamp,
  type ReportInput,
} from "@/lib/drilling/dailyReport";
import type { WellData } from "@/lib/drilling/types";
import { formatDate, formatInches } from "@/lib/format";
import { loadWell } from "@/lib/wells/queries";
import { FormSkeleton } from "@/components/app/Skeletons";

export const metadata: Metadata = { title: "Daily report" };

/** New report, or `?date=YYYY-MM-DD` to open that day's report for editing. */
export default function ReportPage({ params, searchParams }: PageProps<"/wells/[id]/report">) {
  return (
    <Suspense fallback={<FormSkeleton label="Loading…" title sections={3} fields={6} />}>
      <Report params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Report({ params, searchParams }: PageProps<"/wells/[id]/report">) {
  const member = await requireMember();
  const { id } = await params;
  const { date } = await searchParams;
  const data = await loadWell(id);
  if (!data) notFound();

  const existing = typeof date === "string" ? data.reports.find((r) => r.reportDate === date) : undefined;
  const initial = existing ? fromSaved(data, existing.id) : blank(data);
  // A date with no saved report (e.g. one still on the device): start that day.
  if (!existing && typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) initial.reportDate = date;

  return (
    <div className="mx-auto max-w-3xl">
      <p className="mb-2 text-sm">
        <Link href={`/wells/${id}`} className="text-slate-500 underline">{data.well.name}</Link>
      </p>
      <h1 className="mb-4 text-2xl font-semibold">
        {existing ? `Report for ${formatDate(existing.reportDate)}` : "New daily report"}
      </h1>
      {!canWriteDrilling(member.role) ? (
        <p className="text-sm text-slate-600">Viewers can&apos;t write reports.</p>
      ) : (
        <ReportForm
          userId={member.userId}
          well={data.well}
          reports={data.reports}
          initial={initial}
          isEdit={Boolean(existing)}
          sections={data.sections.map((s) => ({
            id: s.id,
            label: `${formatInches(s.sizeIn)} (${s.plannedStartFt}–${s.plannedEndFt} ft)`,
          }))}
        />
      )}
    </div>
  );
}

function blank(data: WellData): ReportInput {
  const d = nextReportDefaults(data.well, data.sections, data.reports);
  return {
    id: crypto.randomUUID(),
    reportDate: d.reportDate,
    depth0600Ft: Number.NaN,
    sectionId: d.sectionId,
    mudWeightPpg: d.mudWeightPpg,
    lossesBbl: null,
    bitBha: d.bitBha,
    remarks: "",
    lines: [],
  };
}

/** A saved report back in form shape; NPT details rejoin their line by start time. */
function fromSaved(data: WellData, reportId: string): ReportInput {
  const r = data.reports.find((x) => x.id === reportId)!;
  const events = data.nptEvents.filter((e) => e.reportId === reportId);
  return {
    id: r.id,
    reportDate: r.reportDate,
    depth0600Ft: r.depth0600Ft,
    sectionId: r.sectionId,
    mudWeightPpg: r.mudWeightPpg,
    lossesBbl: r.lossesBbl,
    bitBha: r.bitBha,
    remarks: r.remarks,
    lines: data.activities
      .filter((a) => a.reportId === reportId)
      .sort((a, b) => clockOrder(a.fromTime) - clockOrder(b.fromTime))
      .map((a) => {
        const start = reportClockToTimestamp(r.reportDate, a.fromTime);
        const event = a.code === "npt" ? events.find((e) => e.startAt.slice(0, 19) === start) : undefined;
        return {
          fromTime: a.fromTime,
          toTime: a.toTime,
          code: a.code,
          description: a.description,
          nptCategory: event?.category ?? null,
          vendor: event?.vendor ?? "",
        };
      }),
  };
}

/** Minutes since 06:00, so lines sort in report order across midnight. */
function clockOrder(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h * 60 + m - 360 + 1440) % 1440;
}
