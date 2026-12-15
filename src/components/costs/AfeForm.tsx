"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveAfe } from "@/app/wells/[id]/costs/afe/actions";
import {
  AFE_CSV_TEMPLATE,
  afeSummary,
  BUCKET_LABELS,
  checkAfe,
  COST_BUCKETS,
  CURRENCIES,
  parseAfeCsv,
  type AfeLine,
  type CostBucket,
  type Currency,
} from "@/lib/costs/afe";
import type { HoleSection } from "@/lib/drilling/types";
import { formatInches, formatMoney } from "@/lib/format";

type Row = { key: number; bucket: CostBucket; sectionId: string; amount: string; currency: Currency };

const input =
  "block w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-base focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200";

let nextKey = 1;
const toRow = (l: AfeLine): Row => ({
  key: nextKey++,
  bucket: l.bucket,
  sectionId: l.sectionId ?? "",
  amount: String(l.budgetAmount),
  currency: l.currency,
});

const amountOf = (s: string) => (s.trim() === "" ? Number.NaN : Number(s.replace(/[,\s₦$]/g, "")));

export function AfeForm(props: {
  wellId: string;
  sections: HoleSection[];
  initial: { lines: AfeLine[]; fxRateUsdNgn: number | null; overrunWarnPct: number };
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(() =>
    props.initial.lines.length ? props.initial.lines.map(toRow) : [toRow({ bucket: "rig", sectionId: null, budgetAmount: 0, currency: "NGN" })],
  );
  const [fx, setFx] = useState(props.initial.fxRateUsdNgn?.toString() ?? "");
  const [warn, setWarn] = useState(String(props.initial.overrunWarnPct));
  const [paste, setPaste] = useState("");
  const [pasteErrors, setPasteErrors] = useState<string[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, start] = useTransition();

  const lines: AfeLine[] = rows.map((r) => ({
    bucket: r.bucket,
    sectionId: r.sectionId || null,
    budgetAmount: amountOf(r.amount),
    currency: r.currency,
  }));
  const fxRate = fx.trim() ? Number(fx) : null;
  const summary = afeSummary(lines, fxRate);
  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const sectionLabel = (s: HoleSection) => `${formatInches(s.sizeIn)} section`;

  function readPaste() {
    const parsed = parseAfeCsv(paste, props.sections);
    setPasteErrors(parsed.errors);
    if (parsed.lines.length) {
      setRows(parsed.lines.map(toRow));
      setPaste("");
    }
  }

  function save() {
    const problems = [
      ...lines.flatMap((l, i) => (Number.isFinite(l.budgetAmount) ? [] : [`Line ${i + 1}: enter an amount.`])),
      ...checkAfe(lines.filter((l) => Number.isFinite(l.budgetAmount)), fxRate, props.sections),
    ];
    if (fx.trim() && !(fxRate! > 0)) problems.push("The exchange rate must be a number above 0.");
    const warnPct = Number(warn);
    if (!(warnPct > 0 && warnPct <= 100)) problems.push("The warning level must be between 1 and 100%.");
    setErrors(problems);
    if (problems.length) return;
    start(async () => {
      const result = await saveAfe({ wellId: props.wellId, lines, fxRateUsdNgn: fxRate, overrunWarnPct: warnPct });
      if (result.errors.length) setErrors(result.errors);
      else {
        router.push(`/wells/${props.wellId}/costs`);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="font-semibold">Paste from Excel</h2>
        <p className="mt-1 text-sm text-slate-500">
          Copy the AFE&apos;s bucket, section (optional), amount and currency (optional) columns. Pasting replaces the lines below.{" "}
          <a
            download="afe-template.csv"
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(AFE_CSV_TEMPLATE)}`}
            className="underline"
          >
            Template
          </a>
        </p>
        <textarea
          aria-label="Pasted AFE"
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          rows={4}
          placeholder={"Rig\t450000\tUSD\nMud\t85,000,000"}
          className={`${input} mt-2 font-mono text-sm`}
        />
        <button
          type="button"
          onClick={readPaste}
          disabled={!paste.trim()}
          className="mt-2 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
        >
          Read pasted lines
        </button>
        {pasteErrors.length > 0 && (
          <ul role="alert" className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-red-700">
            {pasteErrors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 font-semibold">Budget lines</h2>
        <ul className="space-y-3">
          {rows.map((r, i) => (
            <li key={r.key} className="grid grid-cols-2 gap-2 border-b border-slate-100 pb-3 sm:grid-cols-[1.4fr_1.2fr_1.2fr_6rem_auto] sm:items-end">
              <label className="text-sm">
                <span className="text-slate-600">Bucket</span>
                <select aria-label={`Bucket, line ${i + 1}`} value={r.bucket} onChange={(e) => update(r.key, { bucket: e.target.value as CostBucket })} className={input}>
                  {COST_BUCKETS.map((b) => (
                    <option key={b} value={b}>
                      {BUCKET_LABELS[b]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                <span className="text-slate-600">Section</span>
                <select aria-label={`Section, line ${i + 1}`} value={r.sectionId} onChange={(e) => update(r.key, { sectionId: e.target.value })} className={input}>
                  <option value="">Whole well</option>
                  {props.sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {sectionLabel(s)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                <span className="text-slate-600">Amount</span>
                <input
                  aria-label={`Amount, line ${i + 1}`}
                  inputMode="decimal"
                  value={r.amount}
                  onChange={(e) => update(r.key, { amount: e.target.value })}
                  className={input}
                />
              </label>
              <label className="text-sm">
                <span className="text-slate-600">Currency</span>
                <select aria-label={`Currency, line ${i + 1}`} value={r.currency} onChange={(e) => update(r.key, { currency: e.target.value as Currency })} className={input}>
                  {CURRENCIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                className="justify-self-start text-sm text-slate-500 underline hover:text-red-700 sm:mb-2"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => setRows((rs) => [...rs, toRow({ bucket: "other", sectionId: null, budgetAmount: Number.NaN, currency: "NGN" })])}
          className="mt-3 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
        >
          + Add line
        </button>
      </section>

      <section className="grid gap-4 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2">
        <label className="text-sm">
          <span className="font-medium text-slate-700">Exchange rate (₦ per $1)</span>
          <input inputMode="decimal" value={fx} onChange={(e) => setFx(e.target.value)} placeholder="e.g. 1500" className={`${input} mt-1`} />
          <span className="mt-1 block text-xs text-slate-500">Converts USD lines and costs to naira. Needed if any line is in USD.</span>
        </label>
        <label className="text-sm">
          <span className="font-medium text-slate-700">Warn at (% of a bucket&apos;s budget)</span>
          <input inputMode="decimal" value={warn} onChange={(e) => setWarn(e.target.value)} className={`${input} mt-1`} />
          <span className="mt-1 block text-xs text-slate-500">Costs past this share of a bucket are flagged; over 100% is an overrun.</span>
        </label>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4" aria-label="AFE total">
        <p className="text-sm text-slate-500">AFE total</p>
        <p className="text-2xl font-semibold">{formatMoney(summary.totalNgn)}</p>
        {lines.some((l) => l.currency === "USD") && !(fxRate! > 0) && (
          <p className="text-sm text-amber-700">Enter the exchange rate to total the USD lines.</p>
        )}
      </section>

      {errors.length > 0 && (
        <ul role="alert" className="list-disc space-y-0.5 rounded-md bg-red-50 py-2 pr-3 pl-8 text-sm text-red-800">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={save}
        disabled={pending}
        className="w-full rounded-md bg-orange-600 px-4 py-2.5 font-medium text-white hover:bg-orange-700 disabled:opacity-60 sm:w-auto"
      >
        {pending ? "Saving…" : "Save AFE"}
      </button>
    </div>
  );
}
