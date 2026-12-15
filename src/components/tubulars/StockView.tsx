"use client";

import Link from "next/link";
import { useState } from "react";
import { inputClass } from "@/components/costs/styles";
import { formatFt } from "@/lib/format";
import {
  ITEM_TYPE_LABELS,
  ITEM_TYPES,
  type Item,
  type ItemType,
} from "@/lib/tubulars/items";
import {
  LOCATION_KIND_LABELS,
  countOf,
  plural,
  stockTable,
  type Location,
  type StockLevel,
} from "@/lib/tubulars/stock";

/** Joints and length of each item at each location, with low and below-zero flags. */
export function StockView(props: {
  items: Item[];
  locations: Location[];
  levels: StockLevel[];
  links?: { movements: string; import: string };
}) {
  const [lowJoints, setLowJoints] = useState("10");
  const [search, setSearch] = useState("");
  const [type, setType] = useState<ItemType | "">("");
  const [place, setPlace] = useState("");
  const [onlyFlagged, setOnlyFlagged] = useState(false);

  const threshold = Math.max(0, Number(lowJoints) || 0);
  const rows = stockTable(
    props.items,
    props.locations,
    props.levels,
    threshold,
  );
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = rows.filter(
    (r) =>
      (!type || r.item.type === type) &&
      (!place || r.at.some((a) => a.locationId === place)) &&
      (!onlyFlagged || r.low || r.negative) &&
      words.every((w) => r.item.standardName.toLowerCase().includes(w)),
  );
  const negatives = rows.filter((r) => r.negative).length;
  const lows = rows.filter((r) => r.low && !r.negative).length;
  const held = new Set(props.levels.map((l) => l.locationId));
  const places = props.locations.filter((l) => held.has(l.id));

  if (!rows.length) {
    return (
      <p className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
        No stock recorded yet.{" "}
        {props.links && (
          <>
            <Link href={props.links.import} className="underline">
              Import your stock sheet
            </Link>{" "}
            or{" "}
            <Link href={props.links.movements} className="underline">
              record a receipt
            </Link>
            .
          </>
        )}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {(negatives > 0 || lows > 0) && (
        <section
          aria-label="Stock flags"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          {negatives > 0 && (
            <p>
              <strong>{plural(negatives, "item")} below zero</strong> somewhere:
              a receipt is missing, or a movement was entered twice.
            </p>
          )}
          {lows > 0 && (
            <p>
              <strong>{plural(lows, "item")} low</strong>: fewer than{" "}
              {plural(threshold, "joint")} in the yards.
            </p>
          )}
        </section>
      )}

      <section
        aria-label="Stock filters"
        className="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap"
      >
        <label className="col-span-2 text-sm sm:col-span-1">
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
        <label className="text-sm">
          <span className="text-slate-600">Location</span>
          <select
            value={place}
            onChange={(e) => setPlace(e.target.value)}
            className={inputClass}
          >
            <option value="">All</option>
            {places.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="text-slate-600">Low below (joints in yards)</span>
          <input
            value={lowJoints}
            onChange={(e) => setLowJoints(e.target.value)}
            inputMode="numeric"
            className={`${inputClass} sm:w-28`}
          />
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input
            type="checkbox"
            checked={onlyFlagged}
            onChange={(e) => setOnlyFlagged(e.target.checked)}
          />
          Only flagged
        </label>
      </section>

      <section
        aria-label="Stock"
        className="rounded-lg border border-slate-200 bg-white"
      >
        <p className="border-b border-slate-200 px-4 py-3 font-semibold">
          {shown.length === rows.length
            ? plural(rows.length, "item")
            : `${shown.length} of ${rows.length} items`}{" "}
          in stock
        </p>
        <ul className="divide-y divide-slate-100">
          {shown.map((r) => (
            <li key={r.item.id} className="px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p className="min-w-0 font-medium break-words">
                  {r.item.standardName}
                </p>
                <p className="text-sm whitespace-nowrap">
                  <strong>{countOf(r.item.type, r.joints)}</strong>
                  {r.lengthFt !== 0 && (
                    <span className="text-slate-500">
                      {" "}
                      ·{" "}
                      {r.lengthKnown
                        ? formatFt(r.lengthFt)
                        : `${formatFt(r.lengthFt)} recorded`}
                    </span>
                  )}
                </p>
              </div>
              <ul className="mt-1 flex flex-wrap gap-2 text-sm">
                {r.at.map((a) => (
                  <li
                    key={a.locationId}
                    className={`rounded-md border px-2 py-0.5 ${a.joints < 0 ? "border-red-300 bg-red-50 text-red-800" : "border-slate-200 bg-slate-50"}`}
                  >
                    <span className="text-slate-500">
                      {LOCATION_KIND_LABELS[a.location.kind]}:
                    </span>{" "}
                    {a.location.name} · {countOf(r.item.type, a.joints, true)}
                    {a.lengthFt !== 0 && a.lengthKnown && (
                      <span className="text-slate-500">
                        {" "}
                        · {formatFt(a.lengthFt)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              {(r.negative || r.low) && (
                <p
                  className={`mt-1 text-sm ${r.negative ? "text-red-700" : "text-amber-800"}`}
                >
                  {r.negative
                    ? "Below zero at a location: check its movements."
                    : `Low: ${plural(r.yardJoints, "joint")} in the yards.`}
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
