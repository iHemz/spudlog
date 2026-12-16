"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { importStock } from "@/app/tubulars/actions";
import {
  inputClass,
  primaryButton,
  secondaryButton,
} from "@/components/costs/styles";
import { formatFt } from "@/lib/format";
import type { Item } from "@/lib/tubulars/items";
import {
  LOCATION_KIND_LABELS,
  plural,
  type Location,
  type StockLevel,
} from "@/lib/tubulars/stock";
import {
  planStockImport,
  STOCK_CSV_TEMPLATE,
} from "@/lib/tubulars/stockImport";

const today = () => new Date().toLocaleDateString("en-CA");

/** Paste or upload the current stock sheet; each row is checked and shown before anything is saved. */
export function StockImportView(props: {
  items: Item[];
  /** Saved locations, for matching by name. */
  locations: Location[];
  /** Locations plus wells without one yet, for the default. */
  choices: Location[];
  wells: { id: string; name: string }[];
  levels: StockLevel[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [defaultLocationId, setDefault] = useState("");
  const [movedOn, setMovedOn] = useState(today);
  const [reference, setReference] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [pending, start] = useTransition();

  // A well without a location yet can't match rows by id; the server makes it on import.
  const chosen = props.choices.find((c) => c.id === defaultLocationId);
  const plan = text.trim()
    ? planStockImport(text, {
        items: props.items,
        locations:
          chosen && !props.locations.some((l) => l.id === chosen.id)
            ? [...props.locations, chosen]
            : props.locations,
        wells: props.wells,
        levels: props.levels,
        defaultLocationId: defaultLocationId || null,
      })
    : null;
  const joints = plan?.rows.reduce((s, r) => s + r.joints, 0) ?? 0;

  async function readFile(file: File) {
    setText(await file.text());
    setReference(file.name);
  }

  function save() {
    setMessage(null);
    start(async () => {
      const r = await importStock({
        text,
        defaultLocationId: defaultLocationId || null,
        movedOn,
        reference,
      });
      if (r.errors.length) setMessage({ ok: false, text: r.errors.join(" ") });
      else {
        setMessage({
          ok: true,
          text: `Imported ${plural(r.count ?? 0, "line")} of stock.`,
        });
        setText("");
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-4">
      <section
        aria-label="The stock sheet"
        className="rounded-lg border border-slate-200 bg-white p-4 text-sm"
      >
        <p className="text-slate-600">
          Paste from Excel or choose a CSV file. Columns:{" "}
          <strong>joints</strong>, and the item, either in one column (
          <code>9-5/8&quot; 47# L80 BTC R3</code>) or as size, weight, grade,
          connection and range. Location and length are optional.{" "}
          <a
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(STOCK_CSV_TEMPLATE)}`}
            download="stock-template.csv"
            className="underline"
          >
            Template
          </a>
        </p>
        <p className="mt-1 text-slate-500">
          Each line is added as opening stock at its location (a correction, so
          it shows in the log). Items and yards not yet known are added; new
          items land in the catalogue&apos;s cleanup list if anything looks
          wrong.
        </p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Pasted stock sheet"
          rows={6}
          className={`${inputClass} mt-3 font-mono text-base sm:text-sm`}
          placeholder={STOCK_CSV_TEMPLATE}
        />
        <div className="mt-3 grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap">
          <label
            className={`${secondaryButton} col-span-2 inline-flex cursor-pointer justify-center sm:col-span-1`}
          >
            Choose CSV file
            <input
              type="file"
              accept=".csv,.tsv,.txt,text/csv"
              className="sr-only"
              onChange={(e) =>
                e.target.files?.[0] && readFile(e.target.files[0])
              }
            />
          </label>
          <label>
            <span className="text-slate-600">
              Location, if the sheet has none
            </span>
            <select
              value={defaultLocationId}
              onChange={(e) => setDefault(e.target.value)}
              className={inputClass}
            >
              <option value="">From the sheet</option>
              {props.choices.map((c) => (
                <option key={c.id} value={c.id}>
                  {LOCATION_KIND_LABELS[c.kind]}: {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="text-slate-600">Stock as at</span>
            <input
              type="date"
              value={movedOn}
              onChange={(e) => setMovedOn(e.target.value)}
              className={inputClass}
            />
          </label>
        </div>
      </section>

      {plan && (
        <section
          aria-label="Import preview"
          className="rounded-lg border border-slate-200 bg-white"
        >
          <div className="border-b border-slate-200 p-4 text-sm">
            <p className="font-medium">
              {plural(plan.rows.length, "line")} ready,{" "}
              {plural(joints, "joint")}
              {plan.errors.length > 0 && (
                <span className="text-red-700">
                  {" "}
                  · {plural(plan.errors.length, "problem")}
                </span>
              )}
            </p>
            {plan.newItems.length > 0 && (
              <p className="text-slate-600">
                New items: {plan.newItems.join("; ")}
              </p>
            )}
            {plan.newLocations.length > 0 && (
              <p className="text-slate-600">
                New locations: {plan.newLocations.join("; ")}
              </p>
            )}
            {plan.errors.map((e) => (
              <p key={e} className="text-red-700">
                {e}
              </p>
            ))}
          </div>
          {plan.rows.length > 0 && (
            <ul className="divide-y divide-slate-100">
              {plan.rows.map((r) => (
                <li key={r.row} className="px-4 py-2 text-sm">
                  <p>
                    <span className="text-slate-500">Row {r.row} · </span>
                    <strong className="break-words">{r.itemName}</strong>
                    {!r.itemId && (
                      <span className="ml-1 rounded bg-sky-100 px-1.5 text-xs text-sky-800">
                        new
                      </span>
                    )}
                  </p>
                  <p className="text-slate-600">
                    {r.locationName}
                    {!r.locationId && (
                      <span className="ml-1 rounded bg-sky-100 px-1.5 text-xs text-sky-800">
                        new
                      </span>
                    )}{" "}
                    · {plural(r.joints, "joint")}
                    {r.lengthFt !== null && ` · ${formatFt(r.lengthFt)}`}
                  </p>
                  {r.warnings.map((w) => (
                    <p key={w} className="text-amber-800">
                      ⚠ {w}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
          )}
          {props.canEdit && plan.rows.length > 0 && (
            <div className="border-t border-slate-200 p-4">
              <button
                type="button"
                className={primaryButton}
                disabled={pending}
                onClick={save}
              >
                {pending
                  ? "Importing…"
                  : `Import ${plural(plan.rows.length, "line")}`}
              </button>
              {plan.errors.length > 0 && (
                <p className="mt-2 text-sm text-slate-500">
                  Rows with problems are skipped. Fix them in the sheet and
                  import those again.
                </p>
              )}
            </div>
          )}
        </section>
      )}
      {message && (
        <p
          role="status"
          className={`rounded-md px-3 py-2 text-sm ${message.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
