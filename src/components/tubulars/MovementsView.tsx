"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  addLocation,
  deleteMovement,
  saveMovement,
} from "@/app/tubulars/actions";
import {
  inputClass,
  numberOrNull,
  primaryButton,
  secondaryButton,
} from "@/components/costs/styles";
import { formatDate, formatFt } from "@/lib/format";
import type { Item } from "@/lib/tubulars/items";
import {
  checkMovement,
  LOCATION_KIND_LABELS,
  MOVEMENT_ENDS,
  MOVEMENT_LABELS,
  MOVEMENT_KINDS,
  plural,
  type Location,
  type Movement,
  type MovementKind,
  type StockLevel,
} from "@/lib/tubulars/stock";
import { EmptyState } from "@/components/app/EmptyState";

const today = () => new Date().toLocaleDateString("en-CA");
/** Kinds the form records; runs come from tallies. */
const FORM_KINDS = MOVEMENT_KINDS.filter((k) => k !== "run");
const HINTS: Record<MovementKind, string> = {
  receipt: "New pipe into a yard or well, from a supplier.",
  transfer: "From a yard to a well, or between yards or wells.",
  return:
    "Unused pipe back from a well, or back from a vendor after inspection.",
  reject: "Pipe failed inspection or damaged: out of stock, or to a vendor.",
  correction: "Fix a count after a physical check. Say why.",
  run: "Recorded from the well's tally.",
};

type Draft = {
  kind: MovementKind;
  itemId: string;
  from: string;
  to: string;
  /** Corrections: add to a location, or take from it. */
  direction: "add" | "take";
  joints: string;
  length: string;
  movedOn: string;
  reference: string;
  note: string;
};
const blank = (kind: MovementKind = "receipt"): Draft => ({
  kind,
  itemId: "",
  from: "",
  to: "",
  direction: "add",
  joints: "",
  length: "",
  movedOn: today(),
  reference: "",
  note: "",
});

export function MovementsView(props: {
  items: Item[];
  /** Locations plus wells without one yet (`well:<id>`). */
  choices: Location[];
  /** Saved locations only, for the log's names. */
  locations: Location[];
  movements: Movement[];
  levels: StockLevel[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(blank());
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [pending, start] = useTransition();
  const [place, setPlace] = useState({
    name: "",
    kind: "yard" as "yard" | "vendor",
  });
  const [filter, setFilter] = useState({
    item: "",
    kind: "" as MovementKind | "",
    location: "",
  });
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  const ends = MOVEMENT_ENDS[draft.kind];
  const correction = draft.kind === "correction";
  const showFrom = correction
    ? draft.direction === "take"
    : ends.from !== "none";
  const showTo = correction ? draft.direction === "add" : ends.to !== "none";
  const joints = draft.joints.trim() === "" ? 0 : Number(draft.joints);
  const lengthFt = numberOrNull(draft.length);
  const input = {
    itemId: draft.itemId,
    fromLocationId: showFrom ? draft.from || null : null,
    toLocationId: showTo ? draft.to || null : null,
    kind: draft.kind,
    joints,
    lengthFt: lengthFt !== null && Number.isFinite(lengthFt) ? lengthFt : null,
    movedOn: draft.movedOn,
    reference: draft.reference,
    note: draft.note,
  };
  const touched =
    draft.itemId !== "" || draft.joints !== "" || draft.length !== "";
  const check = checkMovement(input, {
    items: props.items,
    locations: props.choices,
    levels: props.levels,
    today: today(),
  });
  const typing = [
    Number.isNaN(joints) ? "Enter the joints as a number." : "",
    lengthFt !== null && Number.isNaN(lengthFt)
      ? "Enter the length in feet."
      : "",
  ].filter(Boolean);
  const errors = [...typing, ...check.errors];

  const itemName = new Map(props.items.map((i) => [i.id, i.standardName]));
  const placeName = new Map(props.locations.map((l) => [l.id, l.name]));
  const words = filter.item.toLowerCase().split(/\s+/).filter(Boolean);
  const log = props.movements.filter(
    (m) =>
      (!filter.kind || m.kind === filter.kind) &&
      (!filter.location ||
        m.fromLocationId === filter.location ||
        m.toLocationId === filter.location) &&
      words.every((w) =>
        (itemName.get(m.itemId) ?? "").toLowerCase().includes(w),
      ),
  );

  function save() {
    setMessage(null);
    start(async () => {
      const r = await saveMovement(input);
      if (r.errors.length) setMessage({ ok: false, text: r.errors.join(" ") });
      else {
        setMessage({
          ok: true,
          text: `Recorded: ${MOVEMENT_LABELS[draft.kind].toLowerCase()} of ${plural(joints, "joint")}, ${itemName.get(draft.itemId)}.`,
        });
        setDraft({ ...blank(draft.kind), movedOn: draft.movedOn });
        router.refresh();
      }
    });
  }

  function addPlace() {
    setMessage(null);
    start(async () => {
      const r = await addLocation(place);
      setMessage(
        r.errors.length
          ? { ok: false, text: r.errors.join(" ") }
          : { ok: true, text: `Added ${place.name}.` },
      );
      if (!r.errors.length) setPlace({ name: "", kind: place.kind });
      router.refresh();
    });
  }

  function remove(m: Movement) {
    if (
      !window.confirm(
        `Delete this ${MOVEMENT_LABELS[m.kind].toLowerCase()} of ${plural(m.joints, "joint")}? Stock changes back.`,
      )
    )
      return;
    setMessage(null);
    start(async () => {
      const r = await deleteMovement(m.id);
      setMessage(
        r.errors.length
          ? { ok: false, text: r.errors.join(" ") }
          : { ok: true, text: "Movement deleted." },
      );
      router.refresh();
    });
  }

  const placeSelect = (
    label: string,
    value: string,
    onChange: (v: string) => void,
  ) => (
    <label className="text-sm">
      <span className="text-slate-600">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className={inputClass}
      >
        <option value="">Choose…</option>
        {(["yard", "well", "vendor"] as const).map((kind) => {
          const group = props.choices.filter((c) => c.kind === kind);
          return group.length ? (
            <optgroup key={kind} label={`${LOCATION_KIND_LABELS[kind]}s`}>
              {group.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </optgroup>
          ) : null;
        })}
      </select>
    </label>
  );

  return (
    <div className="space-y-6">
      {props.canEdit && (
        <section
          aria-label="Record a movement"
          className="rounded-lg border border-slate-200 bg-white p-4"
        >
          <h2 className="mb-3 font-semibold">Record a movement</h2>
          {props.items.length === 0 ? (
            <EmptyState
              icon="pipe"
              title="Nothing to move yet"
              compact
              action={{ href: "/tubulars/import", label: "Import your stock sheet" }}
              secondary={{ href: "/tubulars/catalogue", label: "Add items to the catalogue" }}
            >
              Movements need items to move.
            </EmptyState>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <label className="text-sm">
                  <span className="text-slate-600">Kind</span>
                  <select
                    value={draft.kind}
                    onChange={(e) =>
                      set({ kind: e.target.value as MovementKind })
                    }
                    className={inputClass}
                  >
                    {FORM_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {MOVEMENT_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>
                {correction && (
                  <label className="text-sm">
                    <span className="text-slate-600">Correction</span>
                    <select
                      value={draft.direction}
                      onChange={(e) =>
                        set({ direction: e.target.value as "add" | "take" })
                      }
                      className={inputClass}
                    >
                      <option value="add">Add to stock</option>
                      <option value="take">Take from stock</option>
                    </select>
                  </label>
                )}
                <label className="col-span-2 text-sm">
                  <span className="text-slate-600">Item</span>
                  <select
                    value={draft.itemId}
                    onChange={(e) => set({ itemId: e.target.value })}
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
                {showFrom &&
                  placeSelect(correction ? "At" : "From", draft.from, (from) =>
                    set({ from }),
                  )}
                {showTo &&
                  placeSelect(
                    correction
                      ? "At"
                      : ends.to === "optional"
                        ? "To (optional)"
                        : "To",
                    draft.to,
                    (to) => set({ to }),
                  )}
                <label className="text-sm">
                  <span className="text-slate-600">Joints</span>
                  <input
                    value={draft.joints}
                    onChange={(e) => set({ joints: e.target.value })}
                    inputMode="numeric"
                    className={inputClass}
                  />
                </label>
                <label className="text-sm">
                  <span className="text-slate-600">Length (ft, optional)</span>
                  <input
                    value={draft.length}
                    onChange={(e) => set({ length: e.target.value })}
                    inputMode="decimal"
                    className={inputClass}
                  />
                </label>
                <label className="text-sm">
                  <span className="text-slate-600">Date</span>
                  <input
                    type="date"
                    value={draft.movedOn}
                    onChange={(e) => set({ movedOn: e.target.value })}
                    className={inputClass}
                  />
                </label>
                <label className="text-sm">
                  <span className="text-slate-600">Reference</span>
                  <input
                    value={draft.reference}
                    onChange={(e) => set({ reference: e.target.value })}
                    placeholder="Waybill, ticket"
                    className={inputClass}
                  />
                </label>
                <label className="col-span-2 text-sm">
                  <span className="text-slate-600">
                    {correction ? "Reason" : "Note (optional)"}
                  </span>
                  <input
                    value={draft.note}
                    onChange={(e) => set({ note: e.target.value })}
                    className={inputClass}
                  />
                </label>
              </div>
              <p className="mt-2 text-sm text-slate-500">{HINTS[draft.kind]}</p>
              {touched && (
                <div aria-live="polite" className="mt-2 space-y-1 text-sm">
                  {errors.map((e) => (
                    <p key={e} className="text-red-700">
                      {e}
                    </p>
                  ))}
                  {!errors.length &&
                    check.warnings.map((w) => (
                      <p key={w} className="text-amber-800">
                        ⚠ {w}
                      </p>
                    ))}
                </div>
              )}
              <button
                type="button"
                className={`${primaryButton} mt-3`}
                disabled={pending || errors.length > 0}
                onClick={save}
              >
                {pending
                  ? "Saving…"
                  : `Record ${MOVEMENT_LABELS[draft.kind].toLowerCase()}`}
              </button>
            </>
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

      <section
        aria-label="Movement log"
        className="rounded-lg border border-slate-200 bg-white"
      >
        <div className="grid grid-cols-2 items-end gap-3 border-b border-slate-200 p-4 sm:flex sm:flex-wrap">
          <h2 className="col-span-2 font-semibold sm:mr-auto">
            {log.length === props.movements.length
              ? plural(props.movements.length, "movement")
              : `${log.length} of ${props.movements.length} movements`}
          </h2>
          <label className="col-span-2 text-sm sm:col-span-1">
            <span className="text-slate-600">Item</span>
            <input
              value={filter.item}
              onChange={(e) => setFilter({ ...filter, item: e.target.value })}
              placeholder="9-5/8"
              className={inputClass}
            />
          </label>
          <label className="text-sm">
            <span className="text-slate-600">Kind</span>
            <select
              value={filter.kind}
              onChange={(e) =>
                setFilter({
                  ...filter,
                  kind: e.target.value as MovementKind | "",
                })
              }
              className={inputClass}
            >
              <option value="">All</option>
              {MOVEMENT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {MOVEMENT_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="text-slate-600">Location</span>
            <select
              value={filter.location}
              onChange={(e) =>
                setFilter({ ...filter, location: e.target.value })
              }
              className={inputClass}
            >
              <option value="">All</option>
              {props.locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {props.movements.length === 0 ? (
          <EmptyState icon="move" title="No movements yet" compact>
            Receipts, transfers to wells and returns to vendors appear here,
            newest first.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100">
            {log.map((m) => (
              <li
                key={m.id}
                className="flex flex-wrap items-start justify-between gap-2 px-4 py-2 text-sm"
              >
                <div className="min-w-0">
                  <p>
                    <span className="font-medium">{formatDate(m.movedOn)}</span>{" "}
                    · {MOVEMENT_LABELS[m.kind]} · {plural(m.joints, "joint")}
                    {m.lengthFt !== null && (
                      <span className="text-slate-500">
                        {" "}
                        · {formatFt(m.lengthFt)}
                      </span>
                    )}
                  </p>
                  <p className="break-words">
                    {itemName.get(m.itemId) ?? "Unknown item"}
                  </p>
                  <p className="text-slate-500">
                    {m.fromLocationId
                      ? placeName.get(m.fromLocationId)
                      : m.kind === "receipt"
                        ? "Supplier"
                        : "Added"}{" "}
                    →{" "}
                    {m.toLocationId
                      ? placeName.get(m.toLocationId)
                      : m.kind === "run"
                        ? "Run in hole"
                        : m.kind === "reject"
                          ? "Out of stock"
                          : "Removed"}
                    {m.reference && ` · ${m.reference}`}
                    {m.note && ` · ${m.note}`}
                  </p>
                </div>
                {props.canEdit && !m.tallyId && (
                  <button
                    type="button"
                    className={secondaryButton}
                    disabled={pending}
                    onClick={() => remove(m)}
                    aria-label={`Delete movement of ${formatDate(m.movedOn)}`}
                  >
                    Delete
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {props.canEdit && (
        <section
          aria-label="Locations"
          className="rounded-lg border border-slate-200 bg-white p-4"
        >
          <h2 className="font-semibold">Yards and vendors</h2>
          <p className="mb-3 text-sm text-slate-500">
            Each well is a location already: it appears once pipe goes to it.
          </p>
          <ul className="mb-3 flex flex-wrap gap-2 text-sm">
            {props.locations
              .filter((l) => l.kind !== "well")
              .map((l) => (
                <li
                  key={l.id}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5"
                >
                  <span className="text-slate-500">
                    {LOCATION_KIND_LABELS[l.kind]}:
                  </span>{" "}
                  {l.name}
                </li>
              ))}
          </ul>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm">
              <span className="text-slate-600">Name</span>
              <input
                value={place.name}
                onChange={(e) => setPlace({ ...place, name: e.target.value })}
                placeholder="Onne yard"
                className={inputClass}
              />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Kind</span>
              <select
                value={place.kind}
                onChange={(e) =>
                  setPlace({
                    ...place,
                    kind: e.target.value as "yard" | "vendor",
                  })
                }
                className={inputClass}
              >
                <option value="yard">Yard</option>
                <option value="vendor">Vendor</option>
              </select>
            </label>
            <button
              type="button"
              className={secondaryButton}
              disabled={pending || !place.name.trim()}
              onClick={addPlace}
            >
              Add location
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
