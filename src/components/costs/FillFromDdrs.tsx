"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { fillFromDdrs } from "@/app/wells/[id]/costs/actions";
import { BUCKET_LABELS } from "@/lib/costs/afe";
import type { Contract, Vendor } from "@/lib/costs/contracts";
import { lineAmount, type CostLine } from "@/lib/costs/costLines";
import { fillSummary, planFill, type DayCharge } from "@/lib/costs/fillFromDdrs";
import type { Activity, DailyReport, NptEvent } from "@/lib/drilling/types";
import { formatDate, formatHours, formatMoney } from "@/lib/format";
import { inputClass, primaryButton } from "./styles";

const ACTION_LABELS: Record<DayCharge["action"], { text: string; className: string }> = {
  new: { text: "New", className: "bg-green-100 text-green-800" },
  replace: { text: "Updated", className: "bg-amber-100 text-amber-900" },
  unchanged: { text: "Already filled", className: "bg-slate-100 text-slate-600" },
  locked: { text: "Invoiced, kept", className: "bg-slate-100 text-slate-600" },
  billed: { text: "Vendor ticket", className: "bg-sky-100 text-sky-800" },
};

export function FillFromDdrs(props: {
  wellId: string;
  reports: Pick<DailyReport, "id" | "reportDate" | "sectionId">[];
  activities: Activity[];
  events: NptEvent[];
  contracts: Contract[];
  vendors: Vendor[];
  /** All cost lines on the well: filled ones, and vendor tickets that stop a day being filled. */
  existing: CostLine[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const plan = planFill({ ...props, from: from || null, to: to || null });
  const s = fillSummary(plan);
  const vendorName = new Map(props.vendors.map((v) => [v.id, v.name]));
  const contractById = new Map(props.contracts.map((c) => [c.id, c]));
  const toWrite = s.newDays + s.replaced + s.removed;
  const totals = (["NGN", "USD"] as const)
    .map((c) => ({ c, sum: s.lines.filter((l) => l.currency === c).reduce((t, l) => t + lineAmount(l.quantity, l.rate), 0) }))
    .filter((t) => t.sum > 0);

  function fill() {
    setMessage(null);
    start(async () => {
      const r = await fillFromDdrs({ wellId: props.wellId, from: from || null, to: to || null });
      if (r.errors.length) setMessage({ ok: false, text: r.errors.join(" ") });
      else {
        const parts = [`Filled ${r.count} ${r.count === 1 ? "day" : "days"}`];
        if (r.replaced) parts.push(`${r.replaced} updated`);
        if (r.removed) parts.push(`${r.removed} old ${r.removed === 1 ? "line" : "lines"} removed`);
        if (r.locked) parts.push(`${r.locked} invoiced or paid left as they were`);
        setMessage({ ok: true, text: `${parts.join(", ")}.` });
        router.refresh();
      }
    });
  }

  if (!props.contracts.some((c) => c.dayRate !== null || c.standbyRate !== null)) {
    return (
      <p className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
        Fill from DDRs needs a contract with a day or standby rate, such as the rig&apos;s. Add one on the{" "}
        <Link href={`/wells/${props.wellId}/costs/contracts`} className="underline">
          Contracts
        </Link>{" "}
        tab.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
        <p>
          Each report day is charged on every contract with a day or standby rate that covers it: the operating hours at the day rate,
          NPT at the standby rate (or the day rate, if there&apos;s none). NPT logged against the contract&apos;s own vendor isn&apos;t
          charged. Filling again updates days whose report changed, and leaves invoiced or paid lines alone. A day already charged
          from the vendor&apos;s ticket isn&apos;t filled, so it isn&apos;t counted twice.
        </p>
        <div className="mt-3 grid max-w-md grid-cols-2 gap-2">
          <label>
            <span className="text-slate-600">From</span>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} />
          </label>
          <label>
            <span className="text-slate-600">To</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
          </label>
        </div>
      </section>

      <section aria-label="Fill summary" className="rounded-lg border border-slate-200 bg-white p-4">
        <p className="font-medium">
          {s.newDays} new, {s.replaced} to update, {s.unchanged} already filled
          {s.locked > 0 && `, ${s.locked} invoiced or paid kept`}
          {s.billed > 0 && `, ${s.billed} billed from the vendor's ticket`}
          {s.removed > 0 && `, ${s.removed} old ${s.removed === 1 ? "line" : "lines"} to remove`}
        </p>
        {totals.length > 0 && <p className="text-sm text-slate-500">New and updated lines: {totals.map((t) => formatMoney(t.sum, t.c)).join(" + ")}</p>}
        {plan.notes.length > 0 && (
          <ul className="mt-2 list-disc pl-5 text-sm text-amber-800">
            {plan.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
        {props.canEdit && (
          <button type="button" className={`${primaryButton} mt-3`} disabled={pending || toWrite === 0} onClick={fill}>
            {pending ? "Filling…" : toWrite === 0 ? "Nothing to fill" : "Fill costs"}
          </button>
        )}
        {message && (
          <p role="status" className={`mt-3 rounded-md px-3 py-2 text-sm ${message.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
            {message.text}{" "}
            {message.ok && (
              <Link href={`/wells/${props.wellId}/costs/lines`} className="underline">
                See the cost lines
              </Link>
            )}
          </p>
        )}
      </section>

      {plan.days.length > 0 && (
        <div className="relative overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <caption className="px-4 py-3 text-left font-semibold">Charges by report day</caption>
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="px-3 py-2 font-medium">Date</th>
                <th className="px-3 py-2 font-medium">Contract</th>
                <th className="px-3 py-2 font-medium">Charges</th>
                <th className="px-3 py-2 font-medium">Zero rate</th>
                <th className="px-3 py-2 font-medium">On save</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {plan.days.map((d) => {
                const c = contractById.get(d.contractId)!;
                const badge = ACTION_LABELS[d.action];
                return (
                  <tr key={`${d.reportId}-${d.contractId}`}>
                    <td className="whitespace-nowrap px-3 py-2">{formatDate(d.costDate)}</td>
                    <td className="px-3 py-2">
                      {vendorName.get(c.vendorId)}
                      <span className="block text-xs text-slate-500">{BUCKET_LABELS[c.bucket]}</span>
                    </td>
                    <td className="px-3 py-2">
                      {d.action === "billed"
                        ? "From the vendor's ticket"
                        : d.lines.length === 0
                          ? "Nothing charged"
                        : d.lines.map((l) => (
                            <span key={l.rateItem} className="block whitespace-nowrap">
                              {l.rateItem === "day" ? "Day rate" : "Standby"} {formatHours(l.quantity * 24)}: {formatMoney(lineAmount(l.quantity, l.rate), l.currency)}
                            </span>
                          ))}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-600">{d.zeroRateHours ? formatHours(d.zeroRateHours) : "—"}</td>
                    <td className="px-3 py-2">
                      <span className={`whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium ${badge.className}`}>{badge.text}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
