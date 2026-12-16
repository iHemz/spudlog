"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addVendor, deleteContract, saveContract, type ContractForm } from "@/app/wells/[id]/costs/actions";
import { BUCKET_LABELS, COST_BUCKETS, CURRENCIES, type CostBucket, type Currency } from "@/lib/costs/afe";
import { checkContract, rateItems, type Contract, type Vendor } from "@/lib/costs/contracts";
import { formatDate, formatMoney } from "@/lib/format";
import { inputClass, numberOrNull, primaryButton, secondaryButton } from "./styles";
import { EmptyState } from "@/components/app/EmptyState";

type Draft = {
  id: string | null;
  vendorId: string;
  bucket: CostBucket;
  description: string;
  currency: Currency;
  dayRate: string;
  standbyRate: string;
  contractValue: string;
  startDate: string;
  endDate: string;
  units: { key: number; name: string; rate: string }[];
};

let nextKey = 1;
const blank = (vendorId = ""): Draft => ({
  id: null,
  vendorId,
  bucket: "rig",
  description: "",
  currency: "NGN",
  dayRate: "",
  standbyRate: "",
  contractValue: "",
  startDate: "",
  endDate: "",
  units: [],
});
const fromContract = (c: Contract): Draft => ({
  id: c.id,
  vendorId: c.vendorId,
  bucket: c.bucket,
  description: c.description,
  currency: c.currency,
  dayRate: c.dayRate?.toString() ?? "",
  standbyRate: c.standbyRate?.toString() ?? "",
  contractValue: c.contractValue?.toString() ?? "",
  startDate: c.startDate ?? "",
  endDate: c.endDate ?? "",
  units: Object.entries(c.unitRates).map(([name, rate]) => ({ key: nextKey++, name, rate: String(rate) })),
});

function toForm(wellId: string, d: Draft): ContractForm {
  return {
    id: d.id,
    wellId,
    vendorId: d.vendorId,
    bucket: d.bucket,
    description: d.description,
    currency: d.currency,
    dayRate: numberOrNull(d.dayRate),
    standbyRate: numberOrNull(d.standbyRate),
    contractValue: numberOrNull(d.contractValue),
    startDate: d.startDate || null,
    endDate: d.endDate || null,
    unitRates: Object.fromEntries(d.units.map((u) => [u.name.trim(), numberOrNull(u.rate) ?? Number.NaN])),
  };
}

export function ContractsManager(props: { wellId: string; vendors: Vendor[]; contracts: Contract[]; canEdit: boolean }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [vendorName, setVendorName] = useState("");
  const [vendorType, setVendorType] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [vendorErrors, setVendorErrors] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const vendorById = new Map(props.vendors.map((v) => [v.id, v]));
  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  function addNewVendor() {
    start(async () => {
      const r = await addVendor(props.wellId, { name: vendorName, serviceType: vendorType });
      setVendorErrors(r.errors);
      if (!r.errors.length) {
        setVendorName("");
        setVendorType("");
        if (draft && !draft.vendorId && r.id) set({ vendorId: r.id });
        router.refresh();
      }
    });
  }

  function save() {
    if (!draft) return;
    const form = toForm(props.wellId, draft);
    const nums = [form.dayRate, form.standbyRate, form.contractValue, ...Object.values(form.unitRates)];
    const problems = [
      ...(nums.some((n) => n !== null && Number.isNaN(n)) ? ["A rate or the value isn't a number."] : []),
      ...(new Set(draft.units.map((u) => u.name.trim().toLowerCase())).size < draft.units.length ? ["Two unit rates have the same name."] : []),
      ...checkContract(form),
    ];
    setErrors(problems);
    if (problems.length) return;
    start(async () => {
      const r = await saveContract(form);
      setErrors(r.errors);
      if (!r.errors.length) {
        setDraft(null);
        router.refresh();
      }
    });
  }

  function remove(c: Contract) {
    const name = vendorById.get(c.vendorId)?.name ?? "this vendor";
    if (!confirm(`Delete the ${name} contract? Its cost lines stay, unlinked.`)) return;
    start(async () => {
      const r = await deleteContract(props.wellId, c.id);
      if (r.errors.length) alert(r.errors.join("\n"));
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <section aria-label="Contracts" className="space-y-3">
        {props.contracts.length === 0 && (
          <EmptyState icon="contract" title="No contracts on this well yet">
            Add each vendor&apos;s rates once{props.canEdit ? " below" : ""}; cost lines then pick them up.
          </EmptyState>
        )}
        {props.contracts.map((c) => (
          <article key={c.id} className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-semibold">
                {vendorById.get(c.vendorId)?.name ?? "Unknown vendor"}{" "}
                <span className="font-normal text-slate-500">· {BUCKET_LABELS[c.bucket]}</span>
              </h3>
              <p className="text-sm text-slate-500">
                {c.startDate || c.endDate
                  ? `${c.startDate ? formatDate(c.startDate) : "Open"} – ${c.endDate ? formatDate(c.endDate) : "open"}`
                  : "No dates"}
              </p>
            </div>
            {c.description && <p className="text-sm text-slate-600">{c.description}</p>}
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {rateItems(c).map((r) => (
                <li key={r.item}>
                  {r.label}: <span className="font-medium">{formatMoney(r.rate, c.currency)}</span>
                </li>
              ))}
              {c.contractValue !== null && (
                <li>
                  Value: <span className="font-medium">{formatMoney(c.contractValue, c.currency)}</span>
                </li>
              )}
            </ul>
            {props.canEdit && (
              <div className="mt-2 flex gap-3 text-sm">
                <button type="button" className="underline" onClick={() => (setErrors([]), setDraft(fromContract(c)))}>
                  Edit
                </button>
                <button type="button" className="text-slate-500 underline hover:text-red-700" onClick={() => remove(c)} disabled={pending}>
                  Delete
                </button>
              </div>
            )}
          </article>
        ))}
        {props.canEdit && !draft && (
          <button type="button" className={secondaryButton} onClick={() => (setErrors([]), setDraft(blank(props.vendors[0]?.id)))}>
            + Add contract
          </button>
        )}
      </section>

      {draft && (
        <section aria-label={draft.id ? "Edit contract" : "New contract"} className="space-y-4 rounded-lg border border-orange-200 bg-white p-4">
          <h2 className="font-semibold">{draft.id ? "Edit contract" : "New contract"}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              <span className="text-slate-600">Vendor</span>
              <select value={draft.vendorId} onChange={(e) => set({ vendorId: e.target.value })} className={inputClass}>
                <option value="">Choose…</option>
                {props.vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Costs go to</span>
              <select value={draft.bucket} onChange={(e) => set({ bucket: e.target.value as CostBucket })} className={inputClass}>
                {COST_BUCKETS.map((b) => (
                  <option key={b} value={b}>
                    {BUCKET_LABELS[b]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="text-slate-600">Description</span>
              <input value={draft.description} onChange={(e) => set({ description: e.target.value })} placeholder="e.g. Rig 12, land rig" className={inputClass} />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Currency</span>
              <select value={draft.currency} onChange={(e) => set({ currency: e.target.value as Currency })} className={inputClass}>
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Contract value (optional)</span>
              <input inputMode="decimal" value={draft.contractValue} onChange={(e) => set({ contractValue: e.target.value })} className={inputClass} />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Day rate</span>
              <input inputMode="decimal" value={draft.dayRate} onChange={(e) => set({ dayRate: e.target.value })} className={inputClass} />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Standby rate</span>
              <input inputMode="decimal" value={draft.standbyRate} onChange={(e) => set({ standbyRate: e.target.value })} className={inputClass} />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Start date</span>
              <input type="date" value={draft.startDate} onChange={(e) => set({ startDate: e.target.value })} className={inputClass} />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">End date</span>
              <input type="date" value={draft.endDate} onChange={(e) => set({ endDate: e.target.value })} className={inputClass} />
            </label>
          </div>

          <fieldset>
            <legend className="text-sm font-medium text-slate-700">Unit rates</legend>
            <p className="text-xs text-slate-500">Charges per item, e.g. &quot;per joint run&quot;, &quot;mob/demob&quot;, &quot;per sack&quot;.</p>
            <ul className="mt-2 space-y-2">
              {draft.units.map((u, i) => (
                <li key={u.key} className="grid grid-cols-[1fr_8rem_auto] items-center gap-2">
                  <input
                    aria-label={`Unit rate name ${i + 1}`}
                    value={u.name}
                    onChange={(e) => set({ units: draft.units.map((x) => (x.key === u.key ? { ...x, name: e.target.value } : x)) })}
                    className={inputClass}
                  />
                  <input
                    aria-label={`Unit rate ${i + 1}`}
                    inputMode="decimal"
                    value={u.rate}
                    onChange={(e) => set({ units: draft.units.map((x) => (x.key === u.key ? { ...x, rate: e.target.value } : x)) })}
                    className={inputClass}
                  />
                  <button type="button" className="text-sm text-slate-500 underline" onClick={() => set({ units: draft.units.filter((x) => x.key !== u.key) })}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className={`${secondaryButton} mt-2`} onClick={() => set({ units: [...draft.units, { key: nextKey++, name: "", rate: "" }] })}>
              + Unit rate
            </button>
          </fieldset>

          {errors.length > 0 && (
            <ul role="alert" className="list-disc space-y-0.5 rounded-md bg-red-50 py-2 pr-3 pl-8 text-sm text-red-800">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={save} disabled={pending} className={primaryButton}>
              {pending ? "Saving…" : "Save contract"}
            </button>
            <button type="button" onClick={() => setDraft(null)} className={secondaryButton}>
              Cancel
            </button>
          </div>
        </section>
      )}

      {props.canEdit && (
        <section aria-label="Add a vendor" className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="font-semibold">Vendors</h2>
          <p className="mb-2 text-sm text-slate-500">
            {props.vendors.length ? props.vendors.map((v) => v.name).join(", ") : "None yet."} Vendors are shared by all your wells.
          </p>
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <label className="text-sm">
              <span className="text-slate-600">Vendor name</span>
              <input value={vendorName} onChange={(e) => setVendorName(e.target.value)} className={inputClass} />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Service (optional)</span>
              <input value={vendorType} onChange={(e) => setVendorType(e.target.value)} placeholder="e.g. Mud" className={inputClass} />
            </label>
            <button type="button" onClick={addNewVendor} disabled={pending || !vendorName.trim()} className={secondaryButton}>
              Add vendor
            </button>
          </div>
          {vendorErrors.length > 0 && (
            <p role="alert" className="mt-2 text-sm text-red-700">
              {vendorErrors.join(" ")}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
