"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { importStatement } from "@/app/wells/[id]/costs/actions";
import { BUCKET_LABELS, COST_BUCKETS, CURRENCIES, type CostBucket, type Currency } from "@/lib/costs/afe";
import type { Contract, Vendor } from "@/lib/costs/contracts";
import { COST_STATUSES, STATUS_LABELS, type CostStatus } from "@/lib/costs/costLines";
import { alreadyRecorded, parseStatementCsv, STATEMENT_CSV_TEMPLATE, type ParsedStatement } from "@/lib/costs/statementImport";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { inputClass, primaryButton, secondaryButton } from "./styles";

/**
 * Paste or upload a vendor's statement, check it against the contract, and
 * save the good lines. Tickets already recorded for the vendor are skipped.
 */
export function StatementImport(props: {
  wellId: string;
  vendors: Vendor[];
  contracts: Contract[];
  /** Ticket refs already recorded on this well, by vendor id. */
  tickets: Record<string, string[]>;
}) {
  const [vendorId, setVendorId] = useState(props.vendors[0]?.id ?? "");
  const [contractId, setContractId] = useState("");
  const [bucket, setBucket] = useState<CostBucket>("other");
  const [currency, setCurrency] = useState<Currency>("NGN");
  const [status, setStatus] = useState<CostStatus>("invoiced");
  const [text, setText] = useState("");
  const [parsed, setParsed] = useState<ParsedStatement | null>(null);
  const [result, setResult] = useState<{ errors: string[]; count?: number; skipped?: number } | null>(null);
  const [pending, start] = useTransition();

  const contracts = props.contracts.filter((c) => c.vendorId === vendorId);
  const contract = contracts.find((c) => c.id === contractId) ?? null;
  const dupes = parsed ? alreadyRecorded(parsed.lines, props.tickets[vendorId] ?? []) : new Set<number>();
  const fresh = parsed ? parsed.lines.filter((l) => !dupes.has(l.row)) : [];
  const reset = () => (setParsed(null), setResult(null));

  function read() {
    setResult(null);
    setParsed(parseStatementCsv(text, { contract, bucket, currency }));
  }

  async function readFile(file: File) {
    const t = await file.text();
    setText(t);
    setResult(null);
    setParsed(parseStatementCsv(t, { contract, bucket, currency }));
  }

  function save() {
    if (!parsed || !fresh.length) return;
    start(async () => {
      const r = await importStatement({
        wellId: props.wellId,
        vendorId,
        contractId: contract?.id ?? null,
        status,
        lines: fresh.map((l) => ({
          costDate: l.costDate,
          bucket: l.bucket,
          description: l.description,
          rateItem: l.rateItem,
          quantity: l.quantity,
          rate: l.rate,
          currency: l.currency,
          ticketRef: l.ticketRef,
        })),
      });
      setResult(r);
      if (!r.errors.length) {
        setParsed(null);
        setText("");
      }
    });
  }

  if (!props.vendors.length) {
    return (
      <p className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
        Add the vendor first, on the{" "}
        <Link href={`/wells/${props.wellId}/costs/contracts`} className="underline">
          Contracts
        </Link>{" "}
        tab.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <section className="grid gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2">
        <label className="text-sm">
          <span className="text-slate-600">Vendor</span>
          <select value={vendorId} onChange={(e) => (setVendorId(e.target.value), setContractId(""), reset())} className={inputClass}>
            {props.vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="text-slate-600">Check against contract</span>
          <select value={contractId} onChange={(e) => (setContractId(e.target.value), reset())} className={inputClass} disabled={!contracts.length}>
            <option value="">{contracts.length ? "No contract" : "This vendor has no contract here"}</option>
            {contracts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.description || BUCKET_LABELS[c.bucket]} ({c.currency})
              </option>
            ))}
          </select>
        </label>
        {!contract && (
          <>
            <label className="text-sm">
              <span className="text-slate-600">Bucket</span>
              <select value={bucket} onChange={(e) => (setBucket(e.target.value as CostBucket), reset())} className={inputClass}>
                {COST_BUCKETS.map((b) => (
                  <option key={b} value={b}>
                    {BUCKET_LABELS[b]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Currency</span>
              <select value={currency} onChange={(e) => (setCurrency(e.target.value as Currency), reset())} className={inputClass}>
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </>
        )}
        <label className="text-sm">
          <span className="text-slate-600">Save as</span>
          <select value={status} onChange={(e) => setStatus(e.target.value as CostStatus)} className={inputClass}>
            {COST_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="font-semibold">The statement</h2>
        <p className="mt-1 text-sm text-slate-500">
          Paste from Excel or choose a CSV file. Columns: date, and amount or rate; ticket, description, item and quantity if the
          statement has them.{" "}
          <a download="vendor-statement-template.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(STATEMENT_CSV_TEMPLATE)}`} className="underline">
            Template
          </a>
        </p>
        <textarea
          aria-label="Pasted statement"
          rows={6}
          value={text}
          onChange={(e) => (setText(e.target.value), reset())}
          className={`${inputClass} mt-2 font-mono text-sm`}
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" className={secondaryButton} disabled={!text.trim()} onClick={read}>
            Check statement
          </button>
          <label className={`${secondaryButton} cursor-pointer`}>
            Choose CSV file
            <input type="file" accept=".csv,.tsv,.txt,text/csv" className="sr-only" onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])} />
          </label>
        </div>
      </section>

      {parsed && (
        <section aria-label="Checked statement" className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
          <p className="font-medium">
            {fresh.length} {fresh.length === 1 ? "line" : "lines"} ready, {formatMoney(fresh.reduce((s, l) => s + l.amount, 0), fresh[0]?.currency ?? currency)}
            {dupes.size > 0 && <span className="font-normal text-slate-500"> · {dupes.size} already recorded, skipped</span>}
            {parsed.errors.length > 0 && <span className="font-normal text-red-700"> · {parsed.errors.length} with problems</span>}
          </p>
          {parsed.errors.length > 0 && (
            <ul role="alert" className="list-disc space-y-0.5 pl-5 text-sm text-red-700">
              {parsed.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          {parsed.lines.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-slate-500">
                  <tr>
                    <th className="py-1 pr-3 font-medium">Row</th>
                    <th className="py-1 pr-3 font-medium">Date</th>
                    <th className="py-1 pr-3 font-medium">Ticket</th>
                    <th className="py-1 pr-3 font-medium">Charge</th>
                    <th className="py-1 pr-3 text-right font-medium">Qty × rate</th>
                    <th className="py-1 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parsed.lines.map((l) => (
                    <tr key={l.row} className={dupes.has(l.row) ? "text-slate-400 line-through" : ""}>
                      <td className="py-1 pr-3">{l.row}</td>
                      <td className="whitespace-nowrap py-1 pr-3">{formatDate(l.costDate)}</td>
                      <td className="py-1 pr-3">{l.ticketRef || "—"}</td>
                      <td className="py-1 pr-3">
                        {l.rateItem ?? BUCKET_LABELS[l.bucket]}
                        {l.description && <span className="block text-xs text-slate-500">{l.description}</span>}
                      </td>
                      <td className="whitespace-nowrap py-1 pr-3 text-right">
                        {formatNumber(l.quantity)} × {formatMoney(l.rate, l.currency)}
                      </td>
                      <td className="whitespace-nowrap py-1 text-right font-medium">{formatMoney(l.amount, l.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <button type="button" className={primaryButton} disabled={pending || !fresh.length} onClick={save}>
            {pending ? "Saving…" : `Save ${fresh.length} ${fresh.length === 1 ? "line" : "lines"}`}
          </button>
        </section>
      )}

      {result && (
        <p role="status" className={result.errors.length ? "rounded-md bg-red-50 px-3 py-2 text-sm text-red-800" : "rounded-md bg-green-50 px-3 py-2 text-sm text-green-800"}>
          {result.errors.length ? (
            result.errors.join(" ")
          ) : (
            <>
              Saved {result.count} {result.count === 1 ? "line" : "lines"}
              {result.skipped ? `; ${result.skipped} already recorded were skipped` : ""}.{" "}
              <Link href={`/wells/${props.wellId}/costs/lines`} className="underline">
                See the cost lines
              </Link>
            </>
          )}
        </p>
      )}
    </div>
  );
}
