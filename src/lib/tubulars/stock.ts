/**
 * Stock and movements. Movements are the record; stock at a location is their
 * sum (ADR-004). Pure: no React, no Supabase.
 *
 * Checks follow the catalogue's rule (ADR-010): wrong shapes block (a transfer
 * with no destination), doubtful numbers warn (taking more joints than the
 * yard holds, or joints too short for their range).
 */
import { formatInches } from "@/lib/format";
import type { Item, ItemType, PipeRange } from "./items";

export const LOCATION_KINDS = ["yard", "well", "vendor"] as const;
export type LocationKind = (typeof LOCATION_KINDS)[number];
export const LOCATION_KIND_LABELS: Record<LocationKind, string> = {
  yard: "Yard",
  well: "Well",
  vendor: "Vendor",
};

export interface Location {
  id: string;
  name: string;
  kind: LocationKind;
  wellId: string | null;
}

export const MOVEMENT_KINDS = [
  "receipt",
  "transfer",
  "return",
  "reject",
  "correction",
  "run",
] as const;
export type MovementKind = (typeof MOVEMENT_KINDS)[number];

export const MOVEMENT_LABELS: Record<MovementKind, string> = {
  receipt: "Receipt",
  transfer: "Transfer",
  return: "Return",
  reject: "Reject",
  correction: "Correction",
  run: "Run in hole",
};

/** Which ends each kind needs. Corrections take exactly one: to adds, from takes away. Runs come from tallies. */
export const MOVEMENT_ENDS: Record<
  MovementKind,
  {
    from: "required" | "none" | "optional";
    to: "required" | "none" | "optional";
  }
> = {
  receipt: { from: "none", to: "required" },
  transfer: { from: "required", to: "required" },
  return: { from: "required", to: "required" },
  reject: { from: "required", to: "optional" },
  correction: { from: "optional", to: "optional" },
  run: { from: "required", to: "none" },
};

export interface MovementInput {
  itemId: string;
  fromLocationId: string | null;
  toLocationId: string | null;
  kind: MovementKind;
  joints: number;
  lengthFt: number | null;
  movedOn: string;
  reference: string;
  note: string;
}

export interface Movement extends MovementInput {
  id: string;
  tallyId: string | null;
}

export interface StockLevel {
  itemId: string;
  locationId: string;
  joints: number;
  lengthFt: number;
  /** False when a movement into or out of it had joints but no length. */
  lengthKnown: boolean;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const key = (itemId: string, locationId: string) => `${itemId}|${locationId}`;

/** What each location holds of each item. Locations an item has passed through and left empty are dropped. */
export function stockLevels(
  movements: Pick<
    Movement,
    "itemId" | "fromLocationId" | "toLocationId" | "joints" | "lengthFt"
  >[],
): StockLevel[] {
  const levels = new Map<string, StockLevel>();
  const apply = (
    itemId: string,
    locationId: string | null,
    sign: 1 | -1,
    joints: number,
    lengthFt: number | null,
  ) => {
    if (!locationId) return;
    const k = key(itemId, locationId);
    const l = levels.get(k) ?? {
      itemId,
      locationId,
      joints: 0,
      lengthFt: 0,
      lengthKnown: true,
    };
    l.joints += sign * joints;
    l.lengthFt = round2(l.lengthFt + sign * (lengthFt ?? 0));
    if (lengthFt === null && joints > 0) l.lengthKnown = false;
    levels.set(k, l);
  };
  for (const m of movements) {
    apply(m.itemId, m.toLocationId, 1, m.joints, m.lengthFt);
    apply(m.itemId, m.fromLocationId, -1, m.joints, m.lengthFt);
  }
  return [...levels.values()].filter((l) => l.joints !== 0 || l.lengthFt !== 0);
}

export function stockAt(
  levels: StockLevel[],
  itemId: string,
  locationId: string,
): StockLevel {
  return (
    levels.find((l) => l.itemId === itemId && l.locationId === locationId) ?? {
      itemId,
      locationId,
      joints: 0,
      lengthFt: 0,
      lengthKnown: true,
    }
  );
}

/** API 5CT length ranges, in feet. */
export const RANGE_FT: Partial<
  Record<ItemType, Record<PipeRange, [number, number]>>
> = {
  casing: { R1: [16, 25], R2: [25, 34], R3: [34, 48] },
  tubing: { R1: [20, 24], R2: [28, 32], R3: [38, 42] },
};
/** Allowance either side of the range for measuring and thread loss. */
export const RANGE_SLACK_FT = 1;

/** Joints of pipe, pieces of anything else: 12 joints, 2 pieces; short: 12 jts, 2 pcs. */
export function countOf(type: ItemType, n: number, short = false): string {
  const pipe = type === "casing" || type === "tubing" || type === "pup";
  return short
    ? plural(n, pipe ? "jt" : "pc", pipe ? "jts" : "pcs")
    : plural(n, pipe ? "joint" : "piece");
}

export const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const ft = (n: number) =>
  `${n.toLocaleString("en-US", { maximumFractionDigits: 1 })} ft`;

export interface MovementCheck {
  errors: string[];
  warnings: string[];
}

/** Checks a movement before it's saved, against what the locations hold now. */
export function checkMovement(
  m: MovementInput,
  ctx: {
    items: Item[];
    locations: Location[];
    levels: StockLevel[];
    today: string;
  },
): MovementCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const item = ctx.items.find((i) => i.id === m.itemId);
  const place = (id: string | null) => ctx.locations.find((l) => l.id === id);
  const ends = MOVEMENT_ENDS[m.kind];

  if (m.kind === "run") errors.push("Runs are recorded from the well's tally.");
  if (!item) errors.push("Choose the item.");
  if (!Number.isInteger(m.joints) || m.joints < 0)
    errors.push("Joints must be a whole number.");
  else if (m.joints === 0 && !(m.lengthFt && m.lengthFt > 0))
    errors.push("Enter the joints, the length, or both.");
  if (m.lengthFt !== null && !(m.lengthFt >= 0))
    errors.push("Enter the length in feet.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(m.movedOn)) errors.push("Enter the date.");
  if (ends.from === "required" && !m.fromLocationId)
    errors.push("Choose where the pipe comes from.");
  if (ends.to === "required" && !m.toLocationId)
    errors.push("Choose where the pipe goes.");
  if (ends.from === "none" && m.fromLocationId)
    errors.push(
      "A receipt comes from outside the company's stock: leave From empty.",
    );
  if (
    m.kind === "correction" &&
    Boolean(m.fromLocationId) === Boolean(m.toLocationId)
  )
    errors.push("A correction adds to one location or takes from one.");
  if (m.kind === "correction" && !m.note.trim())
    errors.push("Say why the stock is corrected.");
  if (m.fromLocationId && m.fromLocationId === m.toLocationId)
    errors.push("From and To are the same place.");
  for (const id of [m.fromLocationId, m.toLocationId])
    if (id && !place(id))
      errors.push("Choose the location again: it's no longer listed.");
  if (errors.length || !item) return { errors, warnings };

  const from = place(m.fromLocationId);
  if (from) {
    const held = stockAt(ctx.levels, item.id, from.id);
    if (m.joints > held.joints) {
      warnings.push(
        `${from.name} holds ${plural(held.joints, "joint")} of this item; taking ${m.joints} leaves ${held.joints - m.joints}. Record the receipt first, or check the count.`,
      );
    }
  }
  const range = item.range && RANGE_FT[item.type]?.[item.range];
  if (range && m.joints > 0 && m.lengthFt) {
    const avg = m.lengthFt / m.joints;
    const [lo, hi] = range;
    if (avg < lo - RANGE_SLACK_FT || avg > hi + RANGE_SLACK_FT) {
      warnings.push(
        `${ft(avg)} a joint is outside ${item.range} ${item.type} (${lo} to ${hi} ft): check the joints and the length.`,
      );
    }
  }
  if (m.movedOn > ctx.today) warnings.push("The date is in the future.");
  return { errors, warnings };
}

export interface StockRow {
  item: Item;
  /** Locations holding it, yards first. */
  at: (StockLevel & { location: Location })[];
  joints: number;
  lengthFt: number;
  lengthKnown: boolean;
  /** Joints in the company's yards: what's free to send. */
  yardJoints: number;
  /** A location shows fewer than zero joints: a movement is missing or wrong. */
  negative: boolean;
  /** Casing or tubing with yard joints below the threshold the screen sets (pups and accessories are counted singly, so never "low"). */
  low: boolean;
}

const KIND_ORDER: Record<LocationKind, number> = {
  yard: 0,
  well: 1,
  vendor: 2,
};

/** One row per item that has had stock, with what each location holds. */
export function stockTable(
  items: Item[],
  locations: Location[],
  levels: StockLevel[],
  lowJoints: number,
): StockRow[] {
  const byId = new Map(locations.map((l) => [l.id, l]));
  return items
    .map((item) => {
      const at = levels
        .filter((l) => l.itemId === item.id && byId.has(l.locationId))
        .map((l) => ({ ...l, location: byId.get(l.locationId)! }))
        .sort(
          (a, b) =>
            KIND_ORDER[a.location.kind] - KIND_ORDER[b.location.kind] ||
            a.location.name.localeCompare(b.location.name),
        );
      const yardJoints = at
        .filter((a) => a.location.kind === "yard")
        .reduce((s, a) => s + a.joints, 0);
      return {
        item,
        at,
        joints: at.reduce((s, a) => s + a.joints, 0),
        lengthFt: round2(at.reduce((s, a) => s + a.lengthFt, 0)),
        lengthKnown: at.every((a) => a.lengthKnown),
        yardJoints,
        negative: at.some((a) => a.joints < 0),
        low:
          (item.type === "casing" || item.type === "tubing") &&
          yardJoints < lowJoints,
      };
    })
    .filter((r) => r.at.length > 0);
}

/** A short label for a size column: 9-5/8". */
export const sizeOf = (item: Item) =>
  item.odIn === null ? "" : formatInches(item.odIn);

/** Prefix for a well that has no location yet: saving creates it. */
export const WELL_CHOICE = "well:";

/**
 * Every place pipe can go: the company's locations, plus each well that has
 * no location yet, as `well:<id>` (its location is made when first used).
 */
export function locationChoices(
  locations: Location[],
  wells: { id: string; name: string }[],
): Location[] {
  const placed = new Set(locations.map((l) => l.wellId).filter(Boolean));
  const extra = wells
    .filter((w) => !placed.has(w.id))
    .map((w) => ({
      id: `${WELL_CHOICE}${w.id}`,
      name: w.name,
      kind: "well" as const,
      wellId: w.id,
    }));
  return [...locations, ...extra].sort(
    (a, b) =>
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.name.localeCompare(b.name),
  );
}
