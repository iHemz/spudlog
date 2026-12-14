"use client";

import { useState, useTransition, type ReactNode } from "react";
import { createWell } from "@/app/wells/new/actions";
import { Alert } from "@/components/auth/LoginForm";
import { parsePlan } from "@/lib/drilling/planImport";
import { formatFt, formatInches, formatNumber } from "@/lib/format";
import { WELL_STATUSES } from "@/lib/wells/setupForm";

type SectionRow = {
  key: number;
  sizeIn: string;
  plannedStartFt: string;
  plannedEndFt: string;
  casingSizeIn: string;
  plannedDays: string;
};

const BIT_SIZES = [36, 26, 17.5, 12.25, 8.5, 6.125, 6];
const CASING_SIZES = [30, 20, 13.375, 9.625, 7, 5.5, 4.5];

const input =
  "mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200";

let nextKey = 1;
const emptySection = (startFt = ""): SectionRow => ({
  key: nextKey++,
  sizeIn: "",
  plannedStartFt: startFt,
  plannedEndFt: "",
  casingSizeIn: "",
  plannedDays: "",
});

/**
 * New well: details, hole sections and the planned curve pasted from Excel.
 * Inputs are controlled so nothing typed is lost when the server sends back
 * an error; the server re-checks everything before saving.
 */
export function NewWellForm() {
  const [fields, setFields] = useState({
    name: "",
    field: "",
    rig: "",
    spudDate: "",
    plannedTdFt: "",
    status: "planned",
  });
  const [sections, setSections] = useState<SectionRow[]>(() => [emptySection("0")]);
  const [planText, setPlanText] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  const setField = (name: keyof typeof fields) => (value: string) =>
    setFields((f) => ({ ...f, [name]: value }));
  const setSection = (key: number, name: keyof SectionRow, value: string) =>
    setSections((rows) => rows.map((r) => (r.key === key ? { ...r, [name]: value } : r)));
  const addSection = () =>
    setSections((rows) => [...rows, emptySection(rows.at(-1)?.plannedEndFt ?? "")]);
  const removeSection = (key: number) => setSections((rows) => rows.filter((r) => r.key !== key));

  const plan = planText.trim() ? parsePlan(planText) : null;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors([]);
    startTransition(async () => {
      try {
        const result = await createWell({
          fields,
          sections: sections.map(({ key, ...s }) => (void key, s)),
          planText,
        });
        // Success redirects; we only get here with errors.
        if (result?.errors.length) {
          setErrors(result.errors);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      } catch (e) {
        // Next.js signals the success redirect by throwing; let it through.
        if (isRedirect(e)) throw e;
        setErrors(["Couldn't reach the server. Check your connection; nothing you typed is lost."]);
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-6">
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

      <Fieldset legend="Well">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Well name">
            <input required maxLength={80} value={fields.name} onChange={(e) => setField("name")(e.target.value)} className={input} />
          </Field>
          <Field label="Field">
            <input maxLength={80} value={fields.field} onChange={(e) => setField("field")(e.target.value)} className={input} />
          </Field>
          <Field label="Rig">
            <input maxLength={80} value={fields.rig} onChange={(e) => setField("rig")(e.target.value)} className={input} />
          </Field>
          <Field label="Spud date (planned or actual)">
            <input required type="date" value={fields.spudDate} onChange={(e) => setField("spudDate")(e.target.value)} className={input} />
          </Field>
          <Field label="Planned TD (ft)">
            <input required type="number" inputMode="decimal" min="1" step="any" value={fields.plannedTdFt} onChange={(e) => setField("plannedTdFt")(e.target.value)} className={input} />
          </Field>
          <Field label="Status">
            <select value={fields.status} onChange={(e) => setField("status")(e.target.value)} className={input}>
              {WELL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s[0].toUpperCase() + s.slice(1)}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Fieldset>

      <Fieldset legend="Hole sections" hint="Top to bottom. Each section starts where the one above ends.">
        <datalist id="bit-sizes">
          {BIT_SIZES.map((s) => (
            <option key={s} value={s} label={formatInches(s)} />
          ))}
        </datalist>
        <datalist id="casing-sizes">
          {CASING_SIZES.map((s) => (
            <option key={s} value={s} label={formatInches(s)} />
          ))}
        </datalist>
        <ol className="space-y-3">
          {sections.map((s, i) => (
            <li key={s.key} className="rounded-md border border-slate-200 p-3">
              <div className="mb-2 flex items-center justify-between text-sm">
                <span className="font-medium">
                  Section {i + 1}
                  {Number(s.sizeIn) > 0 && <span className="text-slate-500"> · {formatInches(Number(s.sizeIn))} hole</span>}
                </span>
                {sections.length > 1 && (
                  <button type="button" onClick={() => removeSection(s.key)} className="text-slate-500 underline hover:text-red-700">
                    Remove
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <NumberCell label="Bit size (in)" list="bit-sizes" value={s.sizeIn} onChange={(v) => setSection(s.key, "sizeIn", v)} required />
                <NumberCell label="Top (ft)" value={s.plannedStartFt} onChange={(v) => setSection(s.key, "plannedStartFt", v)} required />
                <NumberCell label="Bottom (ft)" value={s.plannedEndFt} onChange={(v) => setSection(s.key, "plannedEndFt", v)} required />
                <NumberCell label="Casing (in)" list="casing-sizes" value={s.casingSizeIn} onChange={(v) => setSection(s.key, "casingSizeIn", v)} />
                <NumberCell label="Planned days" value={s.plannedDays} onChange={(v) => setSection(s.key, "plannedDays", v)} />
              </div>
            </li>
          ))}
        </ol>
        <button type="button" onClick={addSection} className="mt-3 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50">
          + Add section
        </button>
      </Fieldset>

      <Fieldset legend="Planned curve" hint="Copy the day and depth columns from your Excel plan and paste them here. A header row is fine.">
        <textarea
          required
          rows={8}
          value={planText}
          onChange={(e) => setPlanText(e.target.value)}
          placeholder={"Day\tDepth (ft)\n0\t0\n3\t1200\n…"}
          spellCheck={false}
          className={`${input} font-mono text-sm`}
          aria-describedby="plan-preview"
        />
        <div id="plan-preview" className="mt-2 text-sm" aria-live="polite">
          {plan && plan.points.length > 0 && (
            <p className="text-slate-600">
              Read {plan.points.length} rows: day {formatNumber(plan.points[0].day)} to day{" "}
              {formatNumber(plan.points.at(-1)!.day)}, reaching {formatFt(Math.max(...plan.points.map((p) => p.plannedDepthFt)))}.
            </p>
          )}
          {plan?.errors.map((e) => (
            <p key={e} className="text-red-700">{e}</p>
          ))}
        </div>
      </Fieldset>

      <button type="submit" disabled={pending} className="w-full rounded-md bg-orange-600 px-4 py-2.5 font-medium text-white hover:bg-orange-700 disabled:opacity-60 sm:w-auto">
        {pending ? "Saving…" : "Create well"}
      </button>
    </form>
  );
}

function isRedirect(e: unknown): boolean {
  return typeof e === "object" && e !== null && "digest" in e && String(e.digest).startsWith("NEXT_REDIRECT");
}

function Fieldset({ legend, hint, children }: { legend: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="rounded-lg border border-slate-200 bg-white p-4">
      <legend className="px-1 font-semibold">{legend}</legend>
      {hint && <p className="mb-3 text-sm text-slate-500">{hint}</p>}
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

function NumberCell(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  list?: string;
  required?: boolean;
}) {
  return (
    <Field label={props.label}>
      <input
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        list={props.list}
        required={props.required}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        className={input}
      />
    </Field>
  );
}
