"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addCostLine, deleteCostLine, setCostStatus, type CostLineForm } from "@/app/wells/[id]/costs/actions";
import { BUCKET_LABELS, COST_BUCKETS, CURRENCIES, toNaira, type CostBucket, type Currency } from "@/lib/costs/afe";
import { contractCovers, rateItems, type Contract, type Vendor } from "@/lib/costs/contracts";
import { checkCostLine, COST_STATUSES, lineAmount, lineLabel, STATUS_LABELS, type CostLine, type CostLineInput, type CostStatus } from "@/lib/costs/costLines";
import type { HoleSection } from "@/lib/drilling/types";
import { formatDate, formatInches, formatMoney, formatNumber, formatQuantity } from "@/lib/format";
import { inputClass, numberOrNull, primaryButton, secondaryButton } from "./styles";
import { EmptyState } from "@/components/app/EmptyState";

type Draft = {
  costDate: string;
  vendorId: string;
  contractId: string;
  rateItem: string;
  bucket: CostBucket;
  sectionId: string;
  description: string;
  quantity: string;
  rate: string;
  currency: Currency;
  status: CostStatus;
  ticketRef: string;
};

const today = () => new Date().toLocaleDateString("en-CA");
const SOURCE_LABELS = { manual: "Entered", ddr: "From DDR", import: "Imported" } as const;

export function CostLinesView(props: {
  wellId: string;
  lines: CostLine[];
  vendors: Vendor[];
  contracts: Contract[];
  sections: HoleSection[];
  fxRateUsdNgn: number | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [bucket, setBucket] = useState("");
  const [vendor, setVendor] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, start] = useTransition();

  const vendorName = new Map(props.vendors.map((v) => [v.id, v.name]));
  const sectionName = new Map(props.sections.map((s) => [s.id, `${formatInches(s.sizeIn)}`]));
  const shown = props.lines.filter(
    (l) => (!bucket || l.bucket === bucket) && (!vendor || l.vendorId === vendor) && (!status || l.status === status),
  );
  const totals = CURRENCIES.map((c) => ({ c, sum: shown.filter((l) => l.currency === c).reduce((s, l) => s + l.amount, 0) })).filter((t) => t.sum > 0);
  const naira = shown.reduce((s, l) => s + toNaira(l.amount, l.currency, props.fxRateUsdNgn), 0);
  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const contract = draft?.contractId ? props.contracts.find((c) => c.id === draft.contractId) : undefined;
  const vendorContracts = draft ? props.contracts.filter((c) => c.vendorId === draft.vendorId) : [];

  function chooseContract(id: string) {
    const c = props.contracts.find((x) => x.id === id);
    if (!c) return set({ contractId: "", rateItem: "" });
    const first = rateItems(c)[0];
    set({ contractId: id, bucket: c.bucket, currency: c.currency, rateItem: first?.item ?? "", rate: first ? String(first.rate) : "" });
  }
  function chooseItem(item: string) {
    const r = contract ? rateItems(contract).find((x) => x.item === item) : undefined;
    set({ rateItem: item, ...(r ? { rate: String(r.rate) } : {}) });
  }
  function chooseVendor(id: string) {
    const options = props.contracts.filter((c) => c.vendorId === id && (!draft || contractCovers(c, draft.costDate)));
    set({ vendorId: id, contractId: "", rateItem: "" });
    if (options.length === 1) chooseContract(options[0].id);
  }

  function formOf(d: Draft): CostLineForm {
    return {
      costDate: d.costDate,
      vendorId: d.vendorId || null,
      contractId: d.contractId || null,
      rateItem: d.rateItem || null,
      bucket: d.bucket,
      sectionId: d.sectionId || null,
      description: d.description,
      quantity: numberOrNull(d.quantity) ?? Number.NaN,
      rate: numberOrNull(d.rate) ?? Number.NaN,
      currency: d.currency,
      status: d.status,
      ticketRef: d.ticketRef,
    };
  }

  function save() {
    if (!draft) return;
    const form = formOf(draft);
    const problems = checkCostLine(form as CostLineInput, contract ?? null);
    setErrors(problems);
    if (problems.length) return;
    start(async () => {
      const r = await addCostLine(props.wellId, form);
      setErrors(r.errors);
      if (!r.errors.length) {
        setDraft(null);
        router.refresh();
      }
    });
  }

  function mark(next: CostStatus) {
    start(async () => {
      const r = await setCostStatus(props.wellId, [...selected], next);
      if (r.errors.length) alert(r.errors.join("\n"));
      setSelected(new Set());
      router.refresh();
    });
  }

  function remove(l: CostLine) {
    if (!confirm(`Delete this ${formatMoney(l.amount, l.currency)} cost from ${formatDate(l.costDate)}?`)) return;
    start(async () => {
      const r = await deleteCostLine(props.wellId, l.id);
      if (r.errors.length) alert(r.errors.join("\n"));
      router.refresh();
    });
  }

  const amountPreview = draft ? lineAmount(numberOrNull(draft.quantity) ?? Number.NaN, numberOrNull(draft.rate) ?? Number.NaN) : Number.NaN;

  return (
    <div className="space-y-4">
      {props.canEdit && !draft && (
        <button
          type="button"
          className={primaryButton}
          onClick={() => {
            setErrors([]);
            setDraft({
              costDate: today(),
              vendorId: "",
              contractId: "",
              rateItem: "",
              bucket: "other",
              sectionId: "",
              description: "",
              quantity: "1",
              rate: "",
              currency: "NGN",
              status: "committed",
              ticketRef: "",
            });
          }}
        >
          + Add cost
        </button>
      )}

      {draft && (
        <section aria-label="New cost" className="space-y-3 rounded-lg border border-orange-200 bg-white p-4">
          <h2 className="font-semibold">New cost</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm">
              <span className="text-slate-600">Date</span>
              <input type="date" value={draft.costDate} onChange={(e) => set({ costDate: e.target.value })} className={inputClass} />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Vendor</span>
              <select value={draft.vendorId} onChange={(e) => chooseVendor(e.target.value)} className={inputClass}>
                <option value="">None</option>
                {props.vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Contract</span>
              <select value={draft.contractId} onChange={(e) => chooseContract(e.target.value)} disabled={!vendorContracts.length} className={inputClass}>
                <option value="">{vendorContracts.length ? "None (enter the rate)" : "No contract"}</option>
                {vendorContracts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.description || BUCKET_LABELS[c.bucket]}
                  </option>
                ))}
              </select>
            </label>
            {contract && (
              <label className="text-sm">
                <span className="text-slate-600">Charge</span>
                <select value={draft.rateItem} onChange={(e) => chooseItem(e.target.value)} className={inputClass}>
                  <option value="">Other amount</option>
                  {rateItems(contract).map((r) => (
                    <option key={r.item} value={r.item}>
                      {r.label} ({formatMoney(r.rate, contract.currency)})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="text-sm">
              <span className="text-slate-600">Bucket</span>
              <select value={draft.bucket} onChange={(e) => set({ bucket: e.target.value as CostBucket })} className={inputClass}>
                {COST_BUCKETS.map((b) => (
                  <option key={b} value={b}>
                    {BUCKET_LABELS[b]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Section</span>
              <select value={draft.sectionId} onChange={(e) => set({ sectionId: e.target.value })} className={inputClass}>
                <option value="">Whole well</option>
                {props.sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {formatInches(s.sizeIn)} section
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Quantity</span>
              <input inputMode="decimal" value={draft.quantity} onChange={(e) => set({ quantity: e.target.value })} className={inputClass} />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Rate</span>
              <input inputMode="decimal" value={draft.rate} onChange={(e) => set({ rate: e.target.value })} className={inputClass} />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Currency</span>
              <select value={draft.currency} onChange={(e) => set({ currency: e.target.value as Currency })} disabled={!!contract} className={inputClass}>
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Status</span>
              <select value={draft.status} onChange={(e) => set({ status: e.target.value as CostStatus })} className={inputClass}>
                {COST_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Ticket or invoice no.</span>
              <input value={draft.ticketRef} onChange={(e) => set({ ticketRef: e.target.value })} className={inputClass} />
            </label>
            <label className="text-sm sm:col-span-3">
              <span className="text-slate-600">Description</span>
              <input value={draft.description} onChange={(e) => set({ description: e.target.value })} className={inputClass} />
            </label>
          </div>
          <p className="text-sm" aria-live="polite">
            Amount: <span className="font-semibold">{Number.isFinite(amountPreview) ? formatMoney(amountPreview, draft.currency) : "—"}</span>
          </p>
          {errors.length > 0 && (
            <ul role="alert" className="list-disc space-y-0.5 rounded-md bg-red-50 py-2 pr-3 pl-8 text-sm text-red-800">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={save} disabled={pending} className={primaryButton}>
              {pending ? "Saving…" : "Save cost"}
            </button>
            <button type="button" onClick={() => setDraft(null)} className={secondaryButton}>
              Cancel
            </button>
          </div>
        </section>
      )}

      <section aria-label="Filters" className="grid grid-cols-3 gap-2">
        <label className="text-sm">
          <span className="text-slate-600">Bucket</span>
          <select value={bucket} onChange={(e) => setBucket(e.target.value)} className={inputClass}>
            <option value="">All</option>
            {COST_BUCKETS.map((b) => (
              <option key={b} value={b}>
                {BUCKET_LABELS[b]}
              </option>
            ))}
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
        <label className="text-sm">
          <span className="text-slate-600">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass}>
            <option value="">All</option>
            {COST_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section aria-label="Total" className="rounded-lg border border-slate-200 bg-white p-4">
        <p className="text-sm text-slate-500">
          {shown.length} of {props.lines.length} cost lines
        </p>
        <p className="text-2xl font-semibold">{Number.isFinite(naira) ? formatMoney(naira) : totals.map((t) => formatMoney(t.sum, t.c)).join(" + ")}</p>
        {totals.length > 1 && Number.isFinite(naira) && (
          <p className="text-sm text-slate-500">
            {totals.map((t) => formatMoney(t.sum, t.c)).join(" + ")} at ₦{formatNumber(props.fxRateUsdNgn ?? 0)}/$
          </p>
        )}
      </section>

      {props.canEdit && selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-slate-100 px-3 py-2 text-sm">
          <span>{selected.size} selected:</span>
          {COST_STATUSES.map((s) => (
            <button key={s} type="button" className={secondaryButton} disabled={pending} onClick={() => mark(s)}>
              Mark {STATUS_LABELS[s].toLowerCase()}
            </button>
          ))}
        </div>
      )}

      {shown.length === 0 ? (
        props.lines.length ? (
          <EmptyState icon="search" title="No cost lines match these filters">
            Clear a filter to see more.
          </EmptyState>
        ) : (
          <EmptyState
            icon="cost"
            title="No costs recorded yet"
            action={props.canEdit ? { href: `/wells/${props.wellId}/costs/fill`, label: "Fill from daily reports" } : undefined}
            secondary={props.canEdit ? { href: `/wells/${props.wellId}/costs/import`, label: "Import a vendor statement" } : undefined}
          >
            Rig and service day rates can be filled from the reports; tickets and one-offs come from statements or a line
            added by hand.
          </EmptyState>
        )
      ) : (
        <div className="relative overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                {props.canEdit && <th className="w-8 px-3 py-2"><span className="sr-only">Select</span></th>}
                <th className="px-3 py-2 font-medium">Date</th>
                <th className="px-3 py-2 font-medium">Vendor</th>
                <th className="px-3 py-2 font-medium">Cost</th>
                <th className="px-3 py-2 text-right font-medium">Qty × rate</th>
                <th className="px-3 py-2 text-right font-medium">Amount</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Ticket</th>
                {props.canEdit && <th className="px-3 py-2"><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((l) => (
                <tr key={l.id}>
                  {props.canEdit && (
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        aria-label={`Select ${formatDate(l.costDate)} ${formatMoney(l.amount, l.currency)}`}
                        checked={selected.has(l.id)}
                        onChange={(e) =>
                          setSelected((s) => {
                            const next = new Set(s);
                            if (e.target.checked) next.add(l.id);
                            else next.delete(l.id);
                            return next;
                          })
                        }
                      />
                    </td>
                  )}
                  <td className="whitespace-nowrap px-3 py-2">{formatDate(l.costDate)}</td>
                  <td className="px-3 py-2">{l.vendorId ? vendorName.get(l.vendorId) : "—"}</td>
                  <td className="px-3 py-2">
                    {lineLabel(l)}
                    {l.sectionId && sectionName.has(l.sectionId) && <span className="text-slate-500"> · {sectionName.get(l.sectionId)}</span>}
                    {l.description && <span className="block text-xs text-slate-500">{l.description}</span>}
                    {l.source !== "manual" && <span className="block text-xs text-slate-400">{SOURCE_LABELS[l.source]}</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right text-slate-600">
                    {formatQuantity(l.quantity)} × {formatMoney(l.rate, l.currency)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-medium">{formatMoney(l.amount, l.currency)}</td>
                  <td className="px-3 py-2">{STATUS_LABELS[l.status]}</td>
                  <td className="px-3 py-2 text-slate-600">{l.ticketRef || "—"}</td>
                  {props.canEdit && (
                    <td className="px-3 py-2">
                      <button type="button" className="text-slate-500 underline hover:text-red-700" disabled={pending} onClick={() => remove(l)}>
                        Delete
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
