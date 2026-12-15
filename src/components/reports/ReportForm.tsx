"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/auth/LoginForm";
import { addDays, checkReportHours } from "@/lib/drilling/calc";
import {
  REPORT_START,
  checkReport,
  lineHours,
  previousReport,
  type LineInput,
  type ReportInput,
} from "@/lib/drilling/dailyReport";
import {
  ACTIVITY_CODES,
  NPT_CATEGORIES,
  type ActivityCode,
  type DailyReport,
  type NptCategory,
  type Well,
} from "@/lib/drilling/types";
import { isReport, type ReportEntry } from "@/lib/offline/outbox";
import { listOutbox, putInOutbox, syncOutbox } from "@/lib/offline/outboxStore";
import { formatFt, formatNumber } from "@/lib/format";

const input =
  "mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200";
const label = (s: string) => s[0].toUpperCase() + s.slice(1);

type Row = LineInput & { key: number };
let nextKey = 1;
const row = (line: Partial<LineInput> = {}): Row => ({
  key: nextKey++,
  fromTime: REPORT_START,
  toTime: "",
  code: "drilling",
  description: "",
  nptCategory: null,
  vendor: "",
  ...line,
});

const numOrNull = (v: string) => (v.trim() === "" ? null : Number(v));
const show = (n: number | null) => (n === null || Number.isNaN(n) ? "" : String(n));

/**
 * The daily drilling report. Lines chain: each starts where the last ended,
 * and the total must reach 24 h before it can be saved. The checks run here
 * as well as on the server, so they work offline. All inputs are controlled,
 * so an error or a dropped connection loses nothing typed.
 */
export function ReportForm(props: {
  userId: string;
  well: Well;
  /** The well's saved reports, so the checks run on the device, offline too. */
  reports: DailyReport[];
  initial: ReportInput;
  isEdit: boolean;
  sections: { id: string; label: string }[];
}) {
  const { initial, well } = props;
  const router = useRouter();
  // A new report gets its id here, on the device: the page may have been
  // opened from the offline cache, where a server-made id would repeat.
  const [reportId, setReportId] = useState(() =>
    props.isEdit || typeof crypto === "undefined" ? initial.id : crypto.randomUUID(),
  );
  /** Reports saved on this device but not yet synced, for this well. */
  const [deviceReports, setDeviceReports] = useState<DailyReport[]>([]);
  const [head, setHead] = useState(() => headOf(initial));
  const [lines, setLines] = useState<Row[]>(() => rowsOf(initial));
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [unsent, setUnsent] = useState<ReportEntry | null>(null);
  const [pending, startTransition] = useTransition();

  // What this device holds for the well: an unsent copy of this report, and
  // other reports still waiting to sync (offline days build on each other).
  useEffect(() => {
    listOutbox()
      .then((all) => {
        const mine = all.filter(isReport).filter((e) => e.userId === props.userId && e.wellId === well.id);
        setUnsent(mine.find((e) => e.id === initial.id || e.report.reportDate === initial.reportDate) ?? null);
        const waiting = mine.filter((e) => e.state === "pending" && e.id !== initial.id);
        setDeviceReports(waiting.map((e) => asDailyReport(e.report, well.id)));
        // A new report opened from the cache starts after the last day saved offline.
        const latest = waiting.map((e) => e.report.reportDate).sort().at(-1);
        if (!props.isEdit && latest && latest >= initial.reportDate) {
          setHead((h) => (h.reportDate === initial.reportDate ? { ...h, reportDate: addDays(latest, 1) } : h));
        }
      })
      .catch(() => setUnsent(null));
  }, [props.userId, props.isEdit, well.id, initial.id, initial.reportDate]);

  // Server reports, overlaid with newer copies waiting on this device.
  const deviceIds = new Set(deviceReports.map((r) => r.id));
  const reports = [...props.reports.filter((r) => !deviceIds.has(r.id)), ...deviceReports];

  function restore(entry: ReportEntry) {
    setReportId(entry.id);
    setHead(headOf(entry.report));
    setLines(rowsOf(entry.report));
    setErrors(entry.errors);
    setUnsent(null);
  }

  const set = (name: keyof typeof head) => (e: { target: { value: string } }) =>
    setHead((h) => ({ ...h, [name]: e.target.value }));

  function setLine(key: number, patch: Partial<LineInput>) {
    setLines((rows) => {
      const i = rows.findIndex((r) => r.key === key);
      const next = rows.map((r) => (r.key === key ? { ...r, ...patch } : r));
      // Keep the chain: the next line starts where this one now ends.
      if (patch.toTime !== undefined && next[i + 1]) next[i + 1] = { ...next[i + 1], fromTime: patch.toTime };
      if (patch.code && patch.code !== "npt") next[i] = { ...next[i], nptCategory: null, vendor: "" };
      return next;
    });
  }
  const addLine = () =>
    setLines((rows) => [...rows, row({ fromTime: rows.at(-1)?.toTime || REPORT_START })]);
  const removeLine = (key: number) =>
    setLines((rows) => {
      const next = rows.filter((r) => r.key !== key);
      return next.map((r, i) => (i === 0 ? { ...r, fromTime: REPORT_START } : { ...r, fromTime: next[i - 1].toTime }));
    });

  const hours = checkReportHours(lines.map((l) => ({ hours: lineHours(l) })));
  const depth = numOrNull(head.depth);
  const previous = previousReport(reports, head.reportDate);
  const footage = depth !== null && previous ? depth - previous.depth0600Ft : null;

  /**
   * Save = write to the device first, then try to send. Offline, the report
   * waits in the outbox and the header sends it when the connection returns.
   */
  function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors([]);
    setNotice(null);
    const report: ReportInput = {
      id: reportId,
      reportDate: head.reportDate,
      depth0600Ft: depth ?? Number.NaN,
      sectionId: head.sectionId || null,
      mudWeightPpg: numOrNull(head.mudWeight),
      lossesBbl: numOrNull(head.losses),
      bitBha: head.bitBha,
      remarks: head.remarks,
      lines: lines.map(({ key, ...l }) => (void key, l)),
    };
    const problems = checkReport(report, { well, reports });
    if (problems.length) {
      setErrors(problems);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    startTransition(async () => {
      try {
        await putInOutbox({
          id: reportId,
          userId: props.userId,
          wellId: well.id,
          wellName: well.name,
          clientUpdatedAt: new Date().toISOString(),
          report,
          state: "pending",
          errors: [],
        });
      } catch {
        setErrors(["This browser can't store the report on the device (private mode?). Nothing was saved."]);
        return;
      }

      const run = await syncOutbox(props.userId);
      if (run.kind === "offline") {
        setNotice("Saved on this device. It will be sent automatically when you're back online.");
      } else if (run.kind === "signed-out") {
        setNotice("Saved on this device. Sign in again and it will be sent.");
      } else {
        const result = run.results.get(reportId);
        if (!result || result.status === "conflict" || result.status === "rejected") {
          setErrors(
            result?.errors?.length
              ? result.errors
              : result?.status === "conflict"
                ? ["Someone saved a newer version of this report, so this edit was not applied."]
                : ["The report was kept on this device; it will be sent again shortly."],
          );
        } else {
          router.push(`/wells/${well.id}`);
          router.refresh();
          return;
        }
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      {unsent && (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          This device has an unsent version of this report
          {unsent.state === "pending" ? " waiting to sync" : unsent.state === "conflict" ? " that conflicted" : " that was refused"}.{" "}
          <button type="button" onClick={() => restore(unsent)} className="font-medium underline">
            Open it
          </button>
        </div>
      )}
      {notice && <Alert kind="info">{notice}</Alert>}
      {errors.length > 0 && (
        <Alert kind="error">
          <p className="font-medium">Please fix {errors.length === 1 ? "this" : "these"}:</p>
          <ul className="mt-1 list-disc pl-5">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Alert>
      )}

      <Fieldset legend="Report">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Report date (06:00)">
            <input type="date" required readOnly={props.isEdit} value={head.reportDate} onChange={set("reportDate")} className={input} />
          </Field>
          <Field label="Depth at 06:00 (ft)">
            <input type="number" required inputMode="decimal" min="0" step="any" value={head.depth} onChange={set("depth")} className={input} />
          </Field>
          <div className="text-sm">
            <span className="font-medium text-slate-700">Footage</span>
            <p className="mt-1 py-2 text-base">
              {footage === null ? "—" : formatFt(footage)}
              {previous && (
                <span className="block text-xs text-slate-500">
                  from {formatFt(previous.depth0600Ft)} on {previous.reportDate}
                </span>
              )}
            </p>
          </div>
          <Field label="Hole section">
            <select value={head.sectionId} onChange={set("sectionId")} className={input}>
              <option value="">—</option>
              {props.sections.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
          </Field>
          <Field label="Mud weight (ppg)">
            <input type="number" inputMode="decimal" min="0" step="any" value={head.mudWeight} onChange={set("mudWeight")} className={input} />
          </Field>
          <Field label="Losses (bbl)">
            <input type="number" inputMode="decimal" min="0" step="any" value={head.losses} onChange={set("losses")} className={input} />
          </Field>
        </div>
        <div className="mt-4">
          <Field label="Bit / BHA">
            <input maxLength={200} value={head.bitBha} onChange={set("bitBha")} className={input} />
          </Field>
        </div>
      </Fieldset>

      <Fieldset legend="Activities, 06:00 to 06:00">
        <ol className="space-y-3">
          {lines.map((l, i) => (
            <li key={l.key} className={`rounded-md border p-3 ${l.code === "npt" ? "border-red-200 bg-red-50/40" : "border-slate-200"}`}>
              <div className="mb-2 flex items-center justify-between text-sm">
                <span className="font-medium">
                  {l.fromTime}–{l.toTime || "…"}
                  <span className="text-slate-500"> · {formatNumber(lineHours(l))} h</span>
                </span>
                {lines.length > 1 && (
                  <button type="button" onClick={() => removeLine(l.key)} className="text-slate-500 underline hover:text-red-700" aria-label={`Remove line ${i + 1}`}>
                    Remove
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Field label="From">
                  <input type="time" required value={l.fromTime} readOnly className={`${input} bg-slate-50`} />
                </Field>
                <Field label="To">
                  <input type="time" required value={l.toTime} onChange={(e) => setLine(l.key, { toTime: e.target.value })} className={input} />
                </Field>
                <Field label="Code">
                  <select value={l.code} onChange={(e) => setLine(l.key, { code: e.target.value as ActivityCode })} className={input}>
                    {ACTIVITY_CODES.map((c) => (
                      <option key={c} value={c}>{c === "npt" ? "NPT" : label(c)}</option>
                    ))}
                  </select>
                </Field>
                {l.code === "npt" && (
                  <Field label="NPT cause">
                    <select required value={l.nptCategory ?? ""} onChange={(e) => setLine(l.key, { nptCategory: (e.target.value || null) as NptCategory | null })} className={input}>
                      <option value="">Choose…</option>
                      {NPT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{label(c)}</option>
                      ))}
                    </select>
                  </Field>
                )}
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <Field label="Description">
                    <input maxLength={500} value={l.description} onChange={(e) => setLine(l.key, { description: e.target.value })} className={input} />
                  </Field>
                </div>
                {l.code === "npt" && (
                  <Field label="Vendor (if any)">
                    <input maxLength={120} value={l.vendor} onChange={(e) => setLine(l.key, { vendor: e.target.value })} className={input} />
                  </Field>
                )}
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={addLine} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50">
            + Add line
          </button>
          <p
            role="status"
            className={`rounded-full px-3 py-1 text-sm font-medium ${hours.ok ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}
          >
            {formatNumber(hours.totalHours)} of 24 h
            {!hours.ok && (hours.missingHours > 0 ? ` · ${formatNumber(hours.missingHours)} h to go` : " · over 24 h")}
          </p>
        </div>
      </Fieldset>

      <Fieldset legend="Remarks">
        <textarea rows={3} maxLength={2000} value={head.remarks} onChange={set("remarks")} className={input} aria-label="Remarks" />
      </Fieldset>

      <button type="submit" disabled={pending} className="w-full rounded-md bg-orange-600 px-4 py-2.5 font-medium text-white hover:bg-orange-700 disabled:opacity-60 sm:w-auto">
        {pending ? "Saving…" : props.isEdit ? "Save changes" : "Save report"}
      </button>
    </form>
  );
}

function asDailyReport(r: ReportInput, wellId: string): DailyReport {
  return {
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
  };
}

function headOf(r: ReportInput) {
  return {
    reportDate: r.reportDate,
    depth: show(r.depth0600Ft),
    sectionId: r.sectionId ?? "",
    mudWeight: show(r.mudWeightPpg),
    losses: show(r.lossesBbl),
    bitBha: r.bitBha,
    remarks: r.remarks,
  };
}

function rowsOf(r: ReportInput): Row[] {
  return r.lines.length ? r.lines.map((l) => row(l)) : [row()];
}

function Fieldset({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="rounded-lg border border-slate-200 bg-white p-4">
      <legend className="px-1 font-semibold">{legend}</legend>
      {children}
    </fieldset>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-slate-700">{label}</span>
      {children}
    </label>
  );
}
