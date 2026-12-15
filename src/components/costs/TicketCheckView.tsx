"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { removeFilledLines } from "@/app/wells/[id]/costs/actions";
import type { Vendor } from "@/lib/costs/contracts";
import type { CostLine } from "@/lib/costs/costLines";
import type { IssueKind, TicketIssue } from "@/lib/costs/ticketCheck";
import { formatDate, formatMoney, formatQuantity } from "@/lib/format";
import { inputClass, secondaryButton } from "./styles";

const KIND_LABELS: Record<IssueKind, string> = {
  rate: "Wrong rate",
  dates: "Outside the contract",
  duplicate: "Duplicate",
  ddr: "Not supported by the DDR",
  no_ddr: "No DDR",
  double: "Counted twice",
};

export function TicketCheckView(props: { wellId: string; issues: TicketIssue[]; lines: CostLine[]; vendors: Vendor[]; canEdit: boolean }) {
  const router = useRouter();
  const [show, setShow] = useState<"all" | "error" | "warning">("all");
  const [vendor, setVendor] = useState("");
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const lineById = new Map(props.lines.map((l) => [l.id, l]));
  const vendorName = new Map(props.vendors.map((v) => [v.id, v.name]));
  const shown = props.issues.filter((i) => (show === "all" || i.severity === show) && (!vendor || i.vendorId === vendor));
  const errors = props.issues.filter((i) => i.severity === "error").length;
  const warnings = props.issues.length - errors;

  function removeFilled(issue: TicketIssue) {
    start(async () => {
      const r = await removeFilledLines(props.wellId, issue.lineIds);
      setMessage(r.errors.length ? r.errors.join(" ") : `Removed ${r.count} filled ${r.count === 1 ? "line" : "lines"} for ${formatDate(issue.date)}.`);
      router.refresh();
    });
  }

  if (!props.issues.length) {
    return (
      <p role="status" className="rounded-lg border border-green-200 bg-green-50 p-6 text-center text-sm text-green-900">
        Every vendor charge matches its contract and the daily reports.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <section aria-label="Check summary" className="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap">
        <p className="col-span-2 font-medium sm:mr-auto">
          {errors} {errors === 1 ? "problem" : "problems"}, {warnings} {warnings === 1 ? "warning" : "warnings"}
        </p>
        <label className="text-sm">
          <span className="text-slate-600">Show</span>
          <select value={show} onChange={(e) => setShow(e.target.value as typeof show)} className={inputClass}>
            <option value="all">All</option>
            <option value="error">Problems</option>
            <option value="warning">Warnings</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="text-slate-600">Vendor</span>
          <select value={vendor} onChange={(e) => setVendor(e.target.value)} className={inputClass}>
            <option value="">All</option>
            {props.vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
      </section>
      {message && (
        <p role="status" className="rounded-md bg-slate-100 px-3 py-2 text-sm">
          {message}
        </p>
      )}
      <ul className="space-y-3">
        {shown.map((issue, i) => (
          <li
            key={`${issue.kind}-${issue.date}-${i}`}
            className={`rounded-lg border bg-white p-4 ${issue.severity === "error" ? "border-red-200" : "border-amber-200"}`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-semibold">
                <span className={issue.severity === "error" ? "text-red-700" : "text-amber-800"}>{KIND_LABELS[issue.kind]}</span>
                <span className="font-normal text-slate-500">
                  {" "}
                  · {formatDate(issue.date)}
                  {issue.vendorId && ` · ${vendorName.get(issue.vendorId) ?? ""}`}
                </span>
              </p>
            </div>
            <p className="mt-1 text-sm">{issue.message}</p>
            <ul className="mt-2 space-y-0.5 text-xs text-slate-500">
              {issue.lineIds.map((id) => {
                const l = lineById.get(id);
                return l ? (
                  <li key={id}>
                    {l.ticketRef ? `Ticket ${l.ticketRef}: ` : l.source === "ddr" ? "Filled from DDR: " : ""}
                    {l.rateItem ?? "amount"} {formatQuantity(l.quantity)} × {formatMoney(l.rate, l.currency)} = {formatMoney(l.amount, l.currency)}
                  </li>
                ) : null;
              })}
            </ul>
            {issue.kind === "double" && props.canEdit && (
              <button type="button" className={`${secondaryButton} mt-2`} disabled={pending} onClick={() => removeFilled(issue)}>
                Remove the filled lines
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="text-sm text-slate-500">
        Fix a wrong charge on the{" "}
        <Link href={`/wells/${props.wellId}/costs/lines`} className="underline">
          Cost lines
        </Link>{" "}
        tab, or raise it with the vendor before the invoice is paid.
      </p>
    </div>
  );
}
