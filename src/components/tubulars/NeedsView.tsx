"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteNeed, saveNeed } from "@/app/tubulars/actions";
import {
  inputClass,
  primaryButton,
  secondaryButton,
} from "@/components/costs/styles";
import { formatFt, formatInches } from "@/lib/format";
import type { Item } from "@/lib/tubulars/items";
import {
  coverage,
  DEFAULT_SPARE_PCT,
  shortages,
  suggestJoints,
  type StringNeed,
} from "@/lib/tubulars/needs";
import {
  plural,
  type Location,
  type Movement,
  type StockLevel,
} from "@/lib/tubulars/stock";
import { EmptyState } from "@/components/app/EmptyState";

export type NeedSection = {
  id: string;
  wellId: string;
  sizeIn: number;
  startFt: number;
  endFt: number;
  casingIn: number | null;
};

const sectionLabel = (s: NeedSection) =>
  `${formatInches(s.sizeIn)} hole${s.casingIn ? `, ${formatInches(s.casingIn)} casing` : ""} (to ${formatFt(s.endFt)})`;

/**
 * Joints each well needs, against what is at the well, what has been run and
 * what the yards hold. Shortages are what to order; the rest is what to send.
 */
export function NeedsView(props: {
  items: Item[];
  wells: { id: string; name: string }[];
  sections: NeedSection[];
  needs: StringNeed[];
  locations: Location[];
  levels: StockLevel[];
  movements: Movement[];
  canEdit: boolean;
  /** Links for the export and the printable list; none in the playground. */
  exportHref?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [draft, setDraft] = useState({
    wellId: props.wells[0]?.id ?? "",
    sectionId: "",
    itemId: "",
    joints: "",
  });

  const item = new Map(props.items.map((i) => [i.id, i]));
  const wellName = new Map(props.wells.map((w) => [w.id, w.name]));
  const section = new Map(props.sections.map((s) => [s.id, s]));
  const rows = coverage(props.needs, props);
  const short = shortages(rows, props);
  const toOrder = short.filter((s) => s.shortBy > 0);
  const toSend = short.filter((s) => s.shortBy === 0);

  // Suggest from the section's depth, or the well's deepest section for a whole-well string (tubing).
  const wellSections = props.sections.filter((s) => s.wellId === draft.wellId);
  const chosenItem = item.get(draft.itemId);
  const depth = draft.sectionId
    ? section.get(draft.sectionId)?.endFt
    : Math.max(0, ...wellSections.map((s) => s.endFt));
  const suggestion =
    chosenItem && depth ? suggestJoints(depth, chosenItem) : null;
  const joints = Number(draft.joints);
  const canSave =
    draft.wellId && draft.itemId && Number.isInteger(joints) && joints > 0;

  function save() {
    setMessage(null);
    start(async () => {
      const r = await saveNeed({
        wellId: draft.wellId,
        sectionId: draft.sectionId || null,
        itemId: draft.itemId,
        jointsNeeded: joints,
      });
      if (r.errors.length) setMessage({ ok: false, text: r.errors.join(" ") });
      else {
        setMessage({
          ok: true,
          text: `${wellName.get(draft.wellId)} needs ${plural(joints, "joint")} of ${chosenItem?.standardName}.`,
        });
        setDraft({ ...draft, itemId: "", joints: "" });
        router.refresh();
      }
    });
  }

  function remove(n: StringNeed) {
    setMessage(null);
    start(async () => {
      const r = await deleteNeed(n.id);
      setMessage(
        r.errors.length
          ? { ok: false, text: r.errors.join(" ") }
          : { ok: true, text: "Need removed." },
      );
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <section
        aria-label="Shortages"
        className="rounded-lg border border-slate-200 bg-white p-4"
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Shortages</h2>
          <div className="flex gap-2 print:hidden">
            {props.exportHref && (
              <a href={props.exportHref} className={secondaryButton}>
                Excel
              </a>
            )}
            <button
              type="button"
              className={secondaryButton}
              onClick={() => window.print()}
            >
              Print
            </button>
          </div>
        </div>
        {!props.needs.length ? (
          <p className="text-sm text-slate-500">
            Enter what each well needs below to see what to order.
          </p>
        ) : !short.length ? (
          <p className="text-sm text-green-800">
            Every well has what it needs on site or already run.
          </p>
        ) : (
          <div className="space-y-3 text-sm">
            {toOrder.length > 0 && (
              <ul className="space-y-1">
                {toOrder.map((s) => (
                  <li
                    key={s.itemId}
                    className="rounded-md bg-red-50 px-3 py-2 text-red-900"
                  >
                    <strong>
                      Order {plural(s.shortBy, "joint")} of{" "}
                      {item.get(s.itemId)?.standardName}
                    </strong>
                    <span className="block text-red-800">
                      Wells need {s.toSupply} (
                      {s.byWell
                        .map(
                          (b) =>
                            `${wellName.get(b.wellId) ?? "a well"} ${b.joints}`,
                        )
                        .join(", ")}
                      ); the yards hold {s.inYards}.
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {toSend.length > 0 && (
              <ul className="space-y-1">
                {toSend.map((s) => (
                  <li
                    key={s.itemId}
                    className="rounded-md bg-slate-50 px-3 py-2"
                  >
                    Send{" "}
                    {s.byWell
                      .map(
                        (b) =>
                          `${b.joints} to ${wellName.get(b.wellId) ?? "a well"}`,
                      )
                      .join(", ")}
                    : {item.get(s.itemId)?.standardName}
                    <span className="text-slate-500">
                      {" "}
                      · the yards hold {s.inYards}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <section
        aria-label="Needs by well"
        className="rounded-lg border border-slate-200 bg-white"
      >
        <h2 className="border-b border-slate-200 px-4 py-2 font-semibold">
          Needs by well
        </h2>
        {!rows.length ? (
          <EmptyState icon="pipe" title="No needs yet" compact>
            Add the strings each well will run; shortages against stock show
            here.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-medium">Well and item</th>
                  <th className="px-3 py-2 text-right font-medium">Needed</th>
                  <th className="px-3 py-2 text-right font-medium">At well</th>
                  <th className="px-3 py-2 text-right font-medium">Run</th>
                  <th className="px-3 py-2 text-right font-medium">To send</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={`${r.wellId}|${r.itemId}`}
                    className="border-t border-slate-100 align-top"
                  >
                    <td className="px-3 py-2">
                      <span className="font-medium">
                        {wellName.get(r.wellId) ?? "Unknown well"}
                      </span>{" "}
                      · {item.get(r.itemId)?.standardName ?? "Unknown item"}
                      {r.needs.map((n) => (
                        <span
                          key={n.id}
                          className="flex items-center gap-2 text-xs text-slate-500"
                        >
                          {n.sectionId && section.get(n.sectionId)
                            ? sectionLabel(section.get(n.sectionId)!)
                            : "Whole well"}
                          : {n.jointsNeeded}
                          {props.canEdit && (
                            <button
                              type="button"
                              className="px-1 py-2 underline hover:text-red-700 print:hidden"
                              disabled={pending}
                              onClick={() => remove(n)}
                              aria-label={`Remove the need for ${n.jointsNeeded} joints`}
                            >
                              remove
                            </button>
                          )}
                        </span>
                      ))}
                    </td>
                    <td className="px-3 py-2 text-right">{r.needed}</td>
                    <td className="px-3 py-2 text-right">{r.atWell}</td>
                    <td className="px-3 py-2 text-right">{r.run}</td>
                    <td
                      className={`px-3 py-2 text-right font-semibold ${r.toSupply ? "" : "text-green-700"}`}
                    >
                      {r.toSupply || "✓"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {props.canEdit && (
        <section
          aria-label="Add a need"
          className="rounded-lg border border-slate-200 bg-white p-4 print:hidden"
        >
          <h2 className="mb-3 font-semibold">Set what a well needs</h2>
          <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-4">
            <label className="text-sm">
              <span className="text-slate-600">Well</span>
              <select
                value={draft.wellId}
                onChange={(e) =>
                  setDraft({ ...draft, wellId: e.target.value, sectionId: "" })
                }
                className={inputClass}
              >
                {props.wells.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Section</span>
              <select
                value={draft.sectionId}
                onChange={(e) =>
                  setDraft({ ...draft, sectionId: e.target.value })
                }
                className={inputClass}
              >
                <option value="">Whole well</option>
                {wellSections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {sectionLabel(s)}
                  </option>
                ))}
              </select>
            </label>
            <label className="col-span-2 text-sm">
              <span className="text-slate-600">Item</span>
              <select
                value={draft.itemId}
                onChange={(e) => setDraft({ ...draft, itemId: e.target.value })}
                className={inputClass}
              >
                <option value="">Choose…</option>
                {props.items.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.standardName}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Joints needed</span>
              <input
                value={draft.joints}
                onChange={(e) => setDraft({ ...draft, joints: e.target.value })}
                inputMode="numeric"
                className={inputClass}
              />
            </label>
            {suggestion && (
              <button
                type="button"
                className={secondaryButton}
                onClick={() =>
                  setDraft({ ...draft, joints: String(suggestion.joints) })
                }
              >
                Suggest {suggestion.joints}
              </button>
            )}
            <button
              type="button"
              className={primaryButton}
              disabled={pending || !canSave}
              onClick={save}
            >
              Save need
            </button>
          </div>
          {suggestion && (
            <p className="mt-2 text-sm text-slate-500">
              Suggested: {formatFt(depth!)} from surface over{" "}
              {suggestion.jointFt} ft joints, plus {DEFAULT_SPARE_PCT}% spare. A
              liner or a tieback needs its own length.
            </p>
          )}
          {message && (
            <p
              role="status"
              className={`mt-3 rounded-md px-3 py-2 text-sm ${message.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}
            >
              {message.text}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
