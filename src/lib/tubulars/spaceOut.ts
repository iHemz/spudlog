/**
 * Space-out: making the string land at the hanger with the shoe close to its
 * target. A tally is rarely the right length to the inch; the gap is closed
 * with pup joints near the top, and a string that is too long has a joint or
 * two left on the rack. The planner tries every small combination and ranks
 * them: within tolerance first, then pups already at the well, then the
 * fewest changes, then the smallest gap. When nothing lands within
 * tolerance, the closest comes first.
 */
import type { Item } from "./items";
import type { StockLevel } from "./stock";
import {
  lineLabel,
  summarise,
  type TallyInput,
  type TallyLineInput,
} from "./tally";

/** API 5CT pup joint lengths, in feet, offered when the well has none of a length. */
export const STANDARD_PUP_FT = [2, 3, 4, 6, 8, 10, 12, 20];
/** The shoe may land this far above its target by default; it is never planned below it. */
export const DEFAULT_TOLERANCE_FT = 2;
const MAX_PUPS = 3;
const MAX_REMOVED = 2;

export interface PupChoice {
  lengthFt: number;
  /** The catalogue's pup item for this length and connection, if there is one. */
  itemId: string | null;
  /** At the well and not already in the tally. */
  atWell: boolean;
}

export interface SpaceOutPlan {
  add: PupChoice[];
  /** Joints to leave on the rack. */
  remove: { lineId: string; label: string; lengthFt: number }[];
  /** Gap to the hanger after the plan; the shoe lands this far above its target. */
  leftFt: number;
  shoeFt: number;
  withinTolerance: boolean;
}

export interface SpaceOut {
  /** The gap now; negative when the string is too long. Null without shoe and hanger depths. */
  leftFt: number | null;
  /** Already lands within tolerance: nothing to change. */
  spacedOut: boolean;
  /** Best first; empty when spaced out or nothing fits. */
  plans: SpaceOutPlan[];
  /** The pipe the string is mostly made of, which the pups must match. */
  mainItemId: string | null;
}

/** To the hundredth, never -0. */
const round2 = (n: number) => Math.round(n * 100) / 100 || 0;

/** A pup's nominal length from its description or name: "10 ft", "6ft pup". */
export function pupLength(item: Item): number | null {
  const m = `${item.description} ${item.standardName}`.match(
    /(\d+(?:\.\d+)?)\s*(?:ft|')/i,
  );
  return m ? Number(m[1]) : null;
}

/** The item most joints use. */
function mainItem(
  lines: TallyLineInput[],
  items: Map<string, Item>,
): Item | null {
  const count = new Map<string, number>();
  for (const l of lines)
    if (l.kind === "joint" && l.itemId)
      count.set(l.itemId, (count.get(l.itemId) ?? 0) + 1);
  const top = [...count].sort((a, b) => b[1] - a[1])[0];
  return top ? (items.get(top[0]) ?? null) : null;
}

const sameKey = (s: string) => s.replace(/[\s-]/g, "").toLowerCase();

/** Pups that fit the string: catalogue pups of its size and connection, and the standard lengths. */
export function pupChoices(
  tally: TallyInput,
  ctx: { items: Item[]; wellStock: StockLevel[] },
): { choices: (PupChoice & { max: number })[]; mainItemId: string | null } {
  const items = new Map(ctx.items.map((i) => [i.id, i]));
  const main = mainItem(tally.lines, items);
  const fits = ctx.items.filter(
    (i) =>
      i.type === "pup" &&
      main &&
      i.odIn === main.odIn &&
      sameKey(i.connection) === sameKey(main.connection) &&
      pupLength(i) !== null,
  );
  const choices: (PupChoice & { max: number })[] = [];
  for (const item of fits) {
    const held = ctx.wellStock
      .filter((s) => s.itemId === item.id)
      .reduce((s, l) => s + l.joints, 0);
    const used = tally.lines.filter((l) => l.itemId === item.id).length;
    const free = Math.max(0, held - used);
    if (free > 0)
      choices.push({
        lengthFt: pupLength(item)!,
        itemId: item.id,
        atWell: true,
        max: free,
      });
  }
  for (const len of STANDARD_PUP_FT) {
    if (choices.some((c) => c.atWell && c.lengthFt === len)) continue;
    const known = fits.find((i) => pupLength(i) === len);
    choices.push({
      lengthFt: len,
      itemId: known?.id ?? null,
      atWell: false,
      max: MAX_PUPS,
    });
  }
  return { choices, mainItemId: main?.id ?? null };
}

/** Every multiset of up to `left` pups, within each choice's limit. */
function pupSets(
  choices: (PupChoice & { max: number })[],
  left = MAX_PUPS,
  from = 0,
): PupChoice[][] {
  const out: PupChoice[][] = [[]];
  if (left === 0) return out;
  for (let i = from; i < choices.length; i++) {
    for (let k = 1; k <= Math.min(choices[i].max, left); k++) {
      const head = Array<PupChoice>(k).fill({
        lengthFt: choices[i].lengthFt,
        itemId: choices[i].itemId,
        atWell: choices[i].atWell,
      });
      for (const rest of pupSets(choices, left - k, i + 1))
        out.push([...head, ...rest]);
    }
  }
  return out;
}

/** Plans the space-out of a tally. */
export function planSpaceOut(
  tally: TallyInput,
  ctx: { items: Item[]; wellStock: StockLevel[]; toleranceFt?: number },
): SpaceOut {
  const tolerance = ctx.toleranceFt ?? DEFAULT_TOLERANCE_FT;
  const summary = summarise(tally);
  const left = summary.leftToRunFt;
  const { choices, mainItemId } = pupChoices(tally, ctx);
  if (left === null || tally.targetShoeFt === null)
    return { leftFt: null, spacedOut: false, plans: [], mainItemId };
  if (left >= 0 && left <= tolerance)
    return { leftFt: left, spacedOut: true, plans: [], mainItemId };

  // Joints that can stay on the rack: above the float collar (not the shoe track), one per length.
  const collar = tally.lines.findIndex((l) => l.kind === "collar");
  const removable = tally.lines
    .map((line, i) => ({ line, i }))
    .filter(
      ({ line, i }) => line.kind === "joint" && i > collar && line.lengthFt > 0,
    )
    .reverse(); // the top joints first: they are run last
  const byLength = new Map<number, typeof removable>();
  for (const r of removable)
    byLength.set(r.line.lengthFt, [
      ...(byLength.get(r.line.lengthFt) ?? []),
      r,
    ]);
  const removals: (typeof removable)[] = [[]];
  if (left < 0) {
    const lengths = [...byLength.keys()];
    for (const a of lengths) removals.push([byLength.get(a)![0]]);
    for (let x = 0; x < lengths.length; x++) {
      for (let y = x; y < lengths.length; y++) {
        const pick =
          x === y
            ? byLength.get(lengths[x])!.slice(0, 2)
            : [byLength.get(lengths[x])![0], byLength.get(lengths[y])![0]];
        if (pick.length === MAX_REMOVED) removals.push(pick);
      }
    }
  }

  const sets = pupSets(choices);
  const plans: (SpaceOutPlan & { order: number[] })[] = [];
  for (const removed of removals) {
    const freed = removed.reduce((s, r) => s + r.line.lengthFt, 0);
    for (const add of sets) {
      if (!add.length && !removed.length) continue;
      const after = round2(
        left + freed - add.reduce((s, p) => s + p.lengthFt, 0),
      );
      const within = after >= 0 && after <= tolerance;
      // Never plan the shoe below its target; short of tolerance is only offered if nothing fits.
      if (after < 0) continue;
      plans.push({
        add: [...add].sort((p, q) => q.lengthFt - p.lengthFt),
        remove: removed.map((r) => ({
          lineId: r.line.id,
          label: lineLabel(r.line, r.i + 1),
          lengthFt: r.line.lengthFt,
        })),
        leftFt: after,
        shoeFt: round2(tally.targetShoeFt - after),
        withinTolerance: within,
        // Within tolerance: stock, then fewest changes. Otherwise the closest first.
        order: within
          ? [
              0,
              add.filter((p) => !p.atWell).length,
              add.length + removed.length,
              after,
            ]
          : [
              1,
              after,
              add.filter((p) => !p.atWell).length,
              add.length + removed.length,
            ],
      });
    }
  }
  plans.sort((a, b) => {
    for (let k = 0; k < a.order.length; k++)
      if (a.order[k] !== b.order[k]) return a.order[k] - b.order[k];
    return 0;
  });
  // Distinct by what changes, best three.
  const seen = new Set<string>();
  const best: SpaceOutPlan[] = [];
  for (const { order, ...p } of plans) {
    void order;
    const key = `${p.add.map((a) => `${a.lengthFt}${a.atWell}`).join("+")}|${p.remove.map((r) => r.lengthFt).join("+")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    best.push(p);
    if (best.length === 3) break;
  }
  return { leftFt: left, spacedOut: false, plans: best, mainItemId };
}

/**
 * The tally with a plan applied: joints left out, pups at their nominal length
 * just below the top joint (where a space-out pup goes), to be measured.
 */
export function applySpaceOut(
  lines: TallyLineInput[],
  plan: SpaceOutPlan,
  newId: () => string,
): TallyLineInput[] {
  const gone = new Set(plan.remove.map((r) => r.lineId));
  const kept = lines.filter((l) => !gone.has(l.id));
  const pups: TallyLineInput[] = plan.add.map((p) => ({
    id: newId(),
    itemId: p.itemId,
    jointNo: "",
    lengthFt: p.lengthFt,
    kind: "pup",
    note: "Space-out: measure and enter its real length",
  }));
  const at = Math.max(0, kept.length - 1);
  return [...kept.slice(0, at), ...pups, ...kept.slice(at)];
}
