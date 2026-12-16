/**
 * What each well needs against what the company holds. A need is joints of
 * an item for a well (and optionally a hole section). It is covered by what
 * is at the well and what has already been run there; the rest must come
 * from the yards, and what the yards can't supply is a shortage to order.
 */
import type { Item } from "./items";
import {
  RANGE_FT,
  type Location,
  type Movement,
  type StockLevel,
} from "./stock";

export interface StringNeed {
  id: string;
  wellId: string;
  sectionId: string | null;
  itemId: string;
  jointsNeeded: number;
}

export interface NeedCoverage {
  wellId: string;
  itemId: string;
  /** Every need of this item at this well, e.g. the same casing in two sections. */
  needs: StringNeed[];
  needed: number;
  atWell: number;
  /** Joints already run in this well, from its run tallies. */
  run: number;
  /** Still to send to the well. */
  toSupply: number;
}

export interface Shortage {
  itemId: string;
  /** Joints the wells still need, by well. */
  byWell: { wellId: string; joints: number }[];
  toSupply: number;
  /** Joints in the yards (below-zero counts treated as none). */
  inYards: number;
  /** Joints to order; zero when the yards cover it. */
  shortBy: number;
}

/** Needs at each well against stock there and what's been run, one row per well and item. */
export function coverage(
  needs: StringNeed[],
  ctx: { locations: Location[]; levels: StockLevel[]; movements: Movement[] },
): NeedCoverage[] {
  const wellLocation = new Map(
    ctx.locations.filter((l) => l.wellId).map((l) => [l.wellId!, l.id]),
  );
  const groups = new Map<string, StringNeed[]>();
  for (const n of needs) {
    const key = `${n.wellId}|${n.itemId}`;
    groups.set(key, [...(groups.get(key) ?? []), n]);
  }
  return [...groups.values()].map((group) => {
    const { wellId, itemId } = group[0];
    const loc = wellLocation.get(wellId);
    const atWell = loc
      ? Math.max(
          0,
          ctx.levels
            .filter((l) => l.itemId === itemId && l.locationId === loc)
            .reduce((s, l) => s + l.joints, 0),
        )
      : 0;
    const run = loc
      ? ctx.movements
          .filter(
            (m) =>
              m.kind === "run" &&
              m.itemId === itemId &&
              m.fromLocationId === loc,
          )
          .reduce((s, m) => s + m.joints, 0)
      : 0;
    const needed = group.reduce((s, n) => s + n.jointsNeeded, 0);
    return {
      wellId,
      itemId,
      needs: group,
      needed,
      atWell,
      run,
      toSupply: Math.max(0, needed - atWell - run),
    };
  });
}

/** Per item, what the wells still need against the yards: shortages first, then what the yards cover. */
export function shortages(
  rows: NeedCoverage[],
  ctx: { locations: Location[]; levels: StockLevel[] },
): Shortage[] {
  const yards = new Set(
    ctx.locations.filter((l) => l.kind === "yard").map((l) => l.id),
  );
  const byItem = new Map<string, NeedCoverage[]>();
  for (const r of rows)
    if (r.toSupply > 0)
      byItem.set(r.itemId, [...(byItem.get(r.itemId) ?? []), r]);
  return [...byItem]
    .map(([itemId, group]) => {
      const inYards = ctx.levels
        .filter((l) => l.itemId === itemId && yards.has(l.locationId))
        .reduce((s, l) => s + Math.max(0, l.joints), 0);
      const toSupply = group.reduce((s, r) => s + r.toSupply, 0);
      return {
        itemId,
        byWell: group.map((r) => ({ wellId: r.wellId, joints: r.toSupply })),
        toSupply,
        inYards,
        shortBy: Math.max(0, toSupply - inYards),
      };
    })
    .sort((a, b) => b.shortBy - a.shortBy || b.toSupply - a.toSupply);
}

/** Spare joints on top of the string's length, as most programmes carry. */
export const DEFAULT_SPARE_PCT = 5;

/**
 * Joints for a string of a given length: the length over the middle of the
 * item's range, plus spares, rounded up. Null for items without a range.
 */
export function suggestJoints(
  lengthFt: number,
  item: Item,
  sparePct = DEFAULT_SPARE_PCT,
): { joints: number; jointFt: number } | null {
  const range = item.range ? RANGE_FT[item.type]?.[item.range] : undefined;
  if (!range || !(lengthFt > 0)) return null;
  const jointFt = (range[0] + range[1]) / 2;
  return {
    joints: Math.ceil((lengthFt / jointFt) * (1 + sparePct / 100)),
    jointFt,
  };
}
