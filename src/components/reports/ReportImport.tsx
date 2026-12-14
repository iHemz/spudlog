"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { Alert } from "@/components/auth/LoginForm";
import { checkReportHours } from "@/lib/drilling/calc";
import { checkReport, lineHours, sectionForDepth, type ReportInput } from "@/lib/drilling/dailyReport";
import { REPORT_CSV_TEMPLATE, parseReportsCsv } from "@/lib/drilling/reportImport";
import type { DailyReport, HoleSection, Well } from "@/lib/drilling/types";
import { putInOutbox, syncOutbox } from "@/lib/offline/outboxStore";
import { formatDate, formatFt, formatNumber } from "@/lib/format";

type Row = { report: ReportInput; problems: string[]; skip: boolean };

const asDaily = (r: ReportInput, wellId: string): DailyReport => ({
  id: r.id,
  wellId,
  reportDate: r.reportDate,
  depth0600Ft: r.depth0600Ft,
  footageFt: 0,
  sectionId: r.sectionId,
  mudWeightPpg: r.mudWeightPpg,
  lossesBbl: r.lossesBbl,
  bitBha: r.bitBha,
  remarks: r.remarks,
});

/**
 * Check every imported report in date order, each against the ones before it
 * (saved or imported), exactly as the report form would.
 */
function review(imported: ReportInput[], well: Well, saved: DailyReport[], sections: HoleSection[]): Row[] {
  const known = [...saved];
  const savedDates = new Set(saved.map((r) => r.reportDate));
  return imported.map((input) => {
    const report = { ...input, sectionId: sectionForDepth(sections, input.depth0600Ft)?.id ?? null };
    if (savedDates.has(report.reportDate)) {
      return { report, problems: ["Already reported; skipped. Edit that day's report instead."], skip: true };
    }
    const problems = checkReport(report, { well, reports: known });
    if (!problems.length) known.push(asDaily(report, well.id));
    return { report, problems, skip: false };
  });
}

export function ReportImport(props: {
  userId: string;
  well: Well;
  reports: DailyReport[];
  sections: HoleSection[];
}) {
  const { well } = props;
  const [text, setText] = useState("");
  const [outcome, setOutcome] = useState<{ saved: number; waiting: number; refused: string[] } | null>(null);
  const [pending, startTransition] = useTransition();

  // Ids are made once per text, so re-renders don't change them.
  const parsed = useMemo(() => (text.trim() ? parseReportsCsv(text, () => crypto.randomUUID()) : null), [text]);
  const rows = useMemo(
    () => (parsed ? review(parsed.reports, well, props.reports, props.sections) : []),
    [parsed, well, props.reports, props.sections],
  );
  const ready = rows.filter((r) => !r.skip && r.problems.length === 0);

  async function readFile(file: File | undefined) {
    if (!file) return;
    setOutcome(null);
    setText(await file.text());
  }

  function importReports() {
    startTransition(async () => {
      // One millisecond apart, in date order, so they are sent oldest day first.
      const base = Date.now();
      for (const [i, { report }] of ready.entries()) {
        const clientUpdatedAt = new Date(base + i).toISOString();
        await putInOutbox({
          id: report.id,
          userId: props.userId,
          wellId: well.id,
          wellName: well.name,
          clientUpdatedAt,
          report,
          state: "pending",
          errors: [],
        });
      }
      const run = await syncOutbox(props.userId);
      if (run.kind !== "done") {
        setOutcome({ saved: 0, waiting: ready.length, refused: [] });
        return;
      }
      let saved = 0;
      const refused: string[] = [];
      for (const { report } of ready) {
        const result = run.results.get(report.id);
        if (result && ["created", "updated", "stale"].includes(result.status)) saved++;
        else if (result) refused.push(`${report.reportDate}: ${(result.errors ?? ["refused"]).join(" ")}`);
      }
      setOutcome({ saved, waiting: ready.length - saved - refused.length, refused });
      setText("");
    });
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
        <p>
          One row per activity line, with the day&apos;s depth, mud and BHA on its first row. Dates as
          YYYY-MM-DD or DD/MM/YYYY; times as HH:MM; codes: drilling, tripping, casing, cementing,
          circulating, npt, other.
        </p>
        <a
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(REPORT_CSV_TEMPLATE)}`}
          download="spudlog-daily-reports-template.csv"
          className="mt-2 inline-block text-orange-700 underline"
        >
          Download the template
        </a>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="rounded-md border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-50">
            Choose CSV file
            <input type="file" accept=".csv,text/csv,.txt" className="sr-only" onChange={(e) => void readFile(e.target.files?.[0])} />
          </label>
          <span className="text-slate-500">or paste the rows below (Excel cells paste fine)</span>
        </div>
        <textarea
          rows={6}
          value={text}
          onChange={(e) => {
            setOutcome(null);
            setText(e.target.value);
          }}
          spellCheck={false}
          aria-label="CSV rows"
          className="mt-3 block w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200"
        />
      </div>

      {outcome && (
        <Alert kind={outcome.refused.length ? "error" : "info"}>
          <p>
            {outcome.saved} report{outcome.saved === 1 ? "" : "s"} saved
            {outcome.waiting > 0 && `, ${outcome.waiting} kept on this device until the connection returns`}.{" "}
            <Link href={`/wells/${well.id}/reports`} className="underline">See all reports</Link>
          </p>
          {outcome.refused.map((r) => (
            <p key={r}>{r}</p>
          ))}
        </Alert>
      )}

      {parsed?.errors.map((e) => (
        <p key={e} className="text-sm text-red-700">{e}</p>
      ))}

      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                {["Date", "Depth", "Lines", "Hours", "Status"].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {rows.map(({ report, problems, skip }) => {
                const hours = checkReportHours(report.lines.map((l) => ({ hours: lineHours(l) })));
                return (
                  <tr key={report.id} className="border-t border-slate-100 align-top">
                    <td className="whitespace-nowrap px-3 py-2">{formatDate(report.reportDate)}</td>
                    <td className="whitespace-nowrap px-3 py-2">{Number.isNaN(report.depth0600Ft) ? "—" : formatFt(report.depth0600Ft)}</td>
                    <td className="px-3 py-2">{report.lines.length}</td>
                    <td className="px-3 py-2">{formatNumber(hours.totalHours)}</td>
                    <td className="px-3 py-2">
                      {problems.length === 0 ? (
                        <span className="text-emerald-700">Ready</span>
                      ) : (
                        <ul className={skip ? "text-slate-500" : "text-red-700"}>
                          {problems.map((p) => (
                            <li key={p}>{p}</li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {rows.length > 0 && (
        <button
          type="button"
          onClick={importReports}
          disabled={pending || ready.length === 0}
          className="rounded-md bg-orange-600 px-4 py-2.5 font-medium text-white hover:bg-orange-700 disabled:opacity-60"
        >
          {pending ? "Importing…" : `Import ${ready.length} report${ready.length === 1 ? "" : "s"}`}
        </button>
      )}
    </div>
  );
}
