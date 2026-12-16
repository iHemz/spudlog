"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteItem, saveItem } from "@/app/tubulars/actions";
import {
  inputClass,
  numberOrNull,
  primaryButton,
  secondaryButton,
} from "@/components/costs/styles";
import { formatInches } from "@/lib/format";
import {
  API_GRADES,
  checkItem,
  cleanupBacklog,
  ITEM_TYPE_LABELS,
  ITEM_TYPES,
  parseOd,
  PIPE_RANGES,
  standardName,
  type Item,
  type ItemInput,
  type ItemType,
  type PipeRange,
} from "@/lib/tubulars/items";
import { EmptyState } from "@/components/app/EmptyState";

type Draft = {
  id: string | null;
  type: ItemType;
  od: string;
  weight: string;
  grade: string;
  connection: string;
  range: PipeRange | "";
  description: string;
};

const blank = (type: ItemType = "casing"): Draft => ({
  id: null,
  type,
  od: "",
  weight: "",
  grade: "",
  connection: "",
  range: "",
  description: "",
});
const fromItem = (i: Item): Draft => ({
  id: i.id,
  type: i.type,
  od: i.odIn === null ? "" : formatInches(i.odIn).replace('"', ""),
  weight: i.weightLbft?.toString() ?? "",
  grade: i.grade,
  connection: i.connection,
  range: i.range,
  description: i.description,
});

/** The draft as an item, or what's wrong with the numbers typed. */
function read(d: Draft): { item: ItemInput; typing: string[] } {
  const odIn = parseOd(d.od);
  const weightLbft = numberOrNull(d.weight);
  const typing: string[] = [];
  if (d.od.trim() && odIn === null)
    typing.push("Enter the size like 9-5/8, 9 5/8 or 9.625.");
  if (weightLbft !== null && !(weightLbft > 0))
    typing.push("Enter the weight in lb/ft, such as 47.");
  return {
    item: {
      type: d.type,
      odIn,
      weightLbft: weightLbft !== null && weightLbft > 0 ? weightLbft : null,
      grade: d.grade,
      connection: d.connection,
      range: d.range,
      description: d.description,
    },
    typing,
  };
}

export function ItemCatalogue({
  items,
  canEdit,
}: {
  items: Item[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(blank());
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [search, setSearch] = useState("");
  const [type, setType] = useState<ItemType | "">("");
  const [pending, start] = useTransition();

  const { item, typing } = read(draft);
  const check = checkItem(item, items, draft.id);
  const errors = [...typing, ...check.errors];
  const name = standardName(item);
  const backlog = cleanupBacklog(items);
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = items.filter(
    (i) =>
      (!type || i.type === type) &&
      words.every((w) => i.standardName.toLowerCase().includes(w)),
  );
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const pipe = draft.type === "casing" || draft.type === "tubing";

  function save() {
    setMessage(null);
    start(async () => {
      const r = await saveItem({ id: draft.id, ...item });
      if (r.errors.length) setMessage({ ok: false, text: r.errors.join(" ") });
      else {
        setMessage({
          ok: true,
          text: `${draft.id ? "Saved" : "Added"} ${name}.`,
        });
        setDraft(blank(draft.type));
        router.refresh();
      }
    });
  }

  function remove(i: Item) {
    if (!window.confirm(`Delete ${i.standardName} from the catalogue?`)) return;
    setMessage(null);
    start(async () => {
      const r = await deleteItem(i.id);
      setMessage(
        r.errors.length
          ? { ok: false, text: r.errors.join(" ") }
          : { ok: true, text: `Deleted ${i.standardName}.` },
      );
      if (!r.errors.length && draft.id === i.id) setDraft(blank());
      router.refresh();
    });
  }

  function edit(i: Item) {
    setMessage(null);
    setDraft(fromItem(i));
    document
      .getElementById("item-form")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="space-y-6">
      {canEdit && (
        <section
          id="item-form"
          aria-label={draft.id ? "Edit item" : "Add an item"}
          className="scroll-mt-4 rounded-lg border border-slate-200 bg-white p-4"
        >
          <h2 className="mb-3 font-semibold">
            {draft.id ? "Edit item" : "Add an item"}
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="text-sm">
              <span className="text-slate-600">Type</span>
              <select
                value={draft.type}
                onChange={(e) => set({ type: e.target.value as ItemType })}
                className={inputClass}
              >
                {ITEM_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {ITEM_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Size (OD, in)</span>
              <input
                value={draft.od}
                onChange={(e) => set({ od: e.target.value })}
                placeholder="9-5/8"
                className={inputClass}
              />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Weight (lb/ft)</span>
              <input
                value={draft.weight}
                onChange={(e) => set({ weight: e.target.value })}
                inputMode="decimal"
                placeholder="47"
                className={inputClass}
              />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Grade</span>
              <input
                value={draft.grade}
                onChange={(e) => set({ grade: e.target.value })}
                list="api-grades"
                placeholder="L80"
                className={inputClass}
              />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Connection</span>
              <input
                value={draft.connection}
                onChange={(e) => set({ connection: e.target.value })}
                list="connections"
                placeholder="BTC"
                className={inputClass}
              />
            </label>
            {pipe && (
              <label className="text-sm">
                <span className="text-slate-600">Range</span>
                <select
                  value={draft.range}
                  onChange={(e) =>
                    set({ range: e.target.value as PipeRange | "" })
                  }
                  className={inputClass}
                >
                  <option value="">Not known</option>
                  {PIPE_RANGES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label
              className={`text-sm ${pipe ? "col-span-2" : "col-span-2 sm:col-span-3"}`}
            >
              <span className="text-slate-600">
                {draft.type === "accessory"
                  ? "What it is"
                  : draft.type === "pup"
                    ? "Length (optional)"
                    : "Description (optional)"}
              </span>
              <input
                value={draft.description}
                onChange={(e) => set({ description: e.target.value })}
                placeholder={
                  draft.type === "accessory"
                    ? "float shoe"
                    : draft.type === "pup"
                      ? "10 ft"
                      : "Or the whole item, if the spec isn't known"
                }
                className={inputClass}
              />
            </label>
          </div>
          <datalist id="api-grades">
            {API_GRADES.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
          <datalist id="connections">
            {["STC", "LTC", "BTC", "EUE", "NUE"].map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>

          <div aria-live="polite" className="mt-3 space-y-1 text-sm">
            {name && (
              <p>
                <span className="text-slate-500">Saved as </span>
                <strong>{name}</strong>
              </p>
            )}
            {errors.map((e) => (
              <p key={e} className="text-red-700">
                {e}
              </p>
            ))}
            {check.warnings.map((w) => (
              <p key={w} className="text-amber-800">
                ⚠ {w}
              </p>
            ))}
            {check.warnings.length > 0 && !errors.length && (
              <p className="text-slate-500">
                You can save it; it will be listed for cleanup.
              </p>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className={primaryButton}
              disabled={pending || !name || errors.length > 0}
              onClick={save}
            >
              {pending ? "Saving…" : draft.id ? "Save item" : "Add item"}
            </button>
            {(draft.id || name) && (
              <button
                type="button"
                className={secondaryButton}
                onClick={() => setDraft(blank(draft.type))}
              >
                {draft.id ? "Cancel" : "Clear"}
              </button>
            )}
          </div>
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

      {backlog.length > 0 && (
        <section
          aria-label="Cleanup"
          className="rounded-lg border border-amber-200 bg-amber-50 p-4"
        >
          <h2 className="font-semibold text-amber-900">
            Cleanup: {backlog.length} {backlog.length === 1 ? "item" : "items"}{" "}
            to check
          </h2>
          <p className="mb-2 text-sm text-amber-900">
            Saved, but something looks wrong or is missing. Fix them when you
            can; nothing is blocked meanwhile.
          </p>
          <ul className="divide-y divide-amber-200">
            {backlog.map(({ item: i, warnings }) => (
              <li
                key={i.id}
                className="flex flex-wrap items-start justify-between gap-2 py-2"
              >
                <div className="min-w-0 text-sm">
                  <p className="font-medium break-words">{i.standardName}</p>
                  {warnings.map((w) => (
                    <p key={w} className="text-amber-900">
                      {w}
                    </p>
                  ))}
                </div>
                {canEdit && (
                  <button
                    type="button"
                    className={secondaryButton}
                    onClick={() => edit(i)}
                    aria-label={`Fix ${i.standardName}`}
                  >
                    Fix
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section
        aria-label="Catalogue"
        className="rounded-lg border border-slate-200 bg-white"
      >
        <div className="flex flex-wrap items-end gap-3 border-b border-slate-200 p-4">
          <h2 className="mr-auto font-semibold">
            {shown.length === items.length
              ? `${items.length} ${items.length === 1 ? "item" : "items"}`
              : `${shown.length} of ${items.length} items`}
          </h2>
          <label className="text-sm">
            <span className="text-slate-600">Search</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="9-5/8 L80"
              className={inputClass}
            />
          </label>
          <label className="text-sm">
            <span className="text-slate-600">Type</span>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as ItemType | "")}
              className={inputClass}
            >
              <option value="">All</option>
              {ITEM_TYPES.map((t) => (
                <option key={t} value={t}>
                  {ITEM_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {items.length === 0 ? (
          <EmptyState icon="pipe" title="No items yet" compact>
            Add the casing and tubing you keep, one line per size, weight, grade
            and connection.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100">
            {shown.map((i) => (
              <li
                key={i.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm"
              >
                <span className="min-w-0 break-words">
                  {i.standardName}{" "}
                  <span className="text-slate-500">
                    · {ITEM_TYPE_LABELS[i.type]}
                  </span>
                </span>
                {canEdit && (
                  <span className="flex gap-2">
                    <button
                      type="button"
                      className={secondaryButton}
                      onClick={() => edit(i)}
                      aria-label={`Edit ${i.standardName}`}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className={secondaryButton}
                      disabled={pending}
                      onClick={() => remove(i)}
                      aria-label={`Delete ${i.standardName}`}
                    >
                      Delete
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
