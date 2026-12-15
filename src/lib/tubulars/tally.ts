/**
 * A running tally: the pieces of a casing or tubing string in the order they
 * go in the hole, each measured on the pipe rack. Position 1 runs first and
 * sits at the bottom (the shoe); depths are from the rotary table (RKB) with
 * the shoe at its target depth. Everything here is derived from the lines.
 */
import type { Item } from "./items";
import { RANGE_FT, RANGE_SLACK_FT, plural, type StockLevel } from "./stock";

export const LINE_KINDS = [
  "joint",
  "pup",
  "shoe",
  "collar",
  "accessory",
] as const;
export type LineKind = (typeof LINE_KINDS)[number];
export const LINE_KIND_LABELS: Record<LineKind, string> = {
  joint: "Joint",
  pup: "Pup joint",
  shoe: "Float shoe",
  collar: "Float collar",
  accessory: "Accessory",
};
/** Item types that suit each kind of line. */
const KIND_TYPES: Record<LineKind, string[]> = {
  joint: ["casing", "tubing"],
  pup: ["pup", "casing", "tubing"],
  shoe: ["accessory"],
  collar: ["accessory"],
  accessory: ["accessory", "crossover"],
};
/** Whether an item suits a kind of line (a casing joint, a float shoe…). */
export const suits = (kind: LineKind, item: Item) =>
  KIND_TYPES[kind].includes(item.type);

/** The item a new line of this kind most likely is: the last one used for that kind, else a match by name. */
export function suggestItem(
  kind: LineKind,
  lines: TallyLineInput[],
  items: Item[],
): string | null {
  const last = [...lines].reverse().find((l) => l.kind === kind && l.itemId);
  if (last) return last.itemId;
  const word = kind === "shoe" ? /shoe/i : kind === "collar" ? /collar/i : null;
  const fit = items.filter(
    (i) => suits(kind, i) && (!word || word.test(i.standardName)),
  );
  if (kind === "pup") return fit.find((i) => i.type === "pup")?.id ?? null;
  if (kind === "joint") {
    const anyJoint = [...lines]
      .reverse()
      .find((l) => l.itemId && l.kind !== "shoe" && l.kind !== "collar");
    return anyJoint?.itemId ?? null;
  }
  return fit.length === 1 || word ? (fit[0]?.id ?? null) : null;
}

/** A shoe track is usually one to three joints between the float shoe and the float collar. */
export const SHOE_TRACK_MAX_JOINTS = 3;
export const MAX_LINE_FT = 100;

export interface TallyLineInput {
  /** Made on the device, so a line keeps its identity through reorders and offline edits. */
  id: string;
  itemId: string | null;
  /** The number painted on the joint, if any. */
  jointNo: string;
  lengthFt: number;
  kind: LineKind;
  note: string;
}

export type TallyStatus = "draft" | "run";

export interface TallyInput {
  id: string;
  sectionId: string | null;
  stringName: string;
  targetShoeFt: number | null;
  /** Depth of the hanger or the top of the string, from RKB; 0 for a string landed at the rotary. */
  targetHangerFt: number | null;
  rkbElevationFt: number | null;
  /** Running order: the first line goes in the hole first. */
  lines: TallyLineInput[];
}

export interface Tally extends TallyInput {
  wellId: string;
  status: TallyStatus;
  runOn: string | null;
  clientUpdatedAt: string;
}

export interface TallyRow {
  line: TallyLineInput;
  position: number;
  /** Length from the bottom of the string to the top of this line. */
  cumulativeFt: number;
  /** From RKB; null without a target shoe depth. */
  bottomFt: number | null;
  topFt: number | null;
}

export interface TallySummary {
  rows: TallyRow[];
  totalFt: number;
  joints: number;
  pups: number;
  /** Depth of the float collar's top, where the plug lands. */
  collarFt: number | null;
  /** Top of the string with the shoe at its target; below zero means pipe above the rotary. */
  topOfStringFt: number | null;
  /** Length still to add to reach the hanger depth; negative when the string is too long. */
  leftToRunFt: number | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const valid = (n: number) => Number.isFinite(n) && n > 0;

/** Cumulative length and depth of every line, and the totals the rig asks for. */
export function summarise(tally: TallyInput): TallySummary {
  const shoe = tally.targetShoeFt;
  let cumulative = 0;
  const rows = tally.lines.map((line, i): TallyRow => {
    const length = valid(line.lengthFt) ? line.lengthFt : 0;
    const bottom = shoe === null ? null : round2(shoe - cumulative);
    cumulative = round2(cumulative + length);
    return {
      line,
      position: i + 1,
      cumulativeFt: cumulative,
      bottomFt: bottom,
      topFt: shoe === null ? null : round2(shoe - cumulative),
    };
  });
  const collar = rows.find((r) => r.line.kind === "collar");
  const topOfString = shoe === null ? null : round2(shoe - cumulative);
  return {
    rows,
    totalFt: cumulative,
    joints: rows.filter((r) => r.line.kind === "joint").length,
    pups: rows.filter((r) => r.line.kind === "pup").length,
    collarFt: collar?.topFt ?? null,
    topOfStringFt: topOfString,
    leftToRunFt:
      topOfString === null || tally.targetHangerFt === null
        ? null
        : round2(topOfString - tally.targetHangerFt),
  };
}

/** How the line is named in messages: its joint number, else its kind and position. */
export const lineLabel = (line: TallyLineInput, position: number) =>
  line.jointNo.trim()
    ? `joint ${line.jointNo.trim()}`
    : `${LINE_KIND_LABELS[line.kind].toLowerCase()} at position ${position}`;

const list = (labels: string[]) =>
  labels.length <= 4
    ? labels.join(", ")
    : `${labels.slice(0, 4).join(", ")} and ${labels.length - 4} more`;

export interface TallyCheck {
  /** Block saving. */
  errors: string[];
  /** Saved, and shown until fixed (ADR-010). */
  warnings: string[];
}

/**
 * Checks a tally. Errors are things the database would refuse or that make
 * the numbers meaningless; warnings are what a materials man would query on
 * the rig floor.
 */
export function checkTally(
  tally: TallyInput,
  ctx: {
    items: Item[];
    /** Stock at this well, to warn when the tally uses more than is there. */
    wellStock?: StockLevel[];
    wellName?: string;
  },
): TallyCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const items = new Map(ctx.items.map((i) => [i.id, i]));
  const at = (i: number) => lineLabel(tally.lines[i], i + 1);

  if (!tally.stringName.trim())
    errors.push('Name the string, e.g. 9-5/8" production casing.');
  if (tally.targetShoeFt !== null && !valid(tally.targetShoeFt))
    errors.push("The shoe depth must be above zero.");
  if (
    tally.targetHangerFt !== null &&
    (!Number.isFinite(tally.targetHangerFt) || tally.targetHangerFt < 0)
  ) {
    errors.push("The hanger depth can't be below zero.");
  } else if (
    tally.targetHangerFt !== null &&
    tally.targetShoeFt !== null &&
    tally.targetHangerFt >= tally.targetShoeFt
  ) {
    errors.push("The hanger must be shallower than the shoe.");
  }

  const badLength = tally.lines.flatMap((l, i) =>
    valid(l.lengthFt) && l.lengthFt < MAX_LINE_FT ? [] : [at(i)],
  );
  if (badLength.length)
    errors.push(
      `Measure ${list(badLength)}: a length between 0 and ${MAX_LINE_FT} ft.`,
    );
  const unknown = tally.lines.flatMap((l, i) =>
    l.itemId && !items.has(l.itemId) ? [at(i)] : [],
  );
  if (unknown.length)
    errors.push(`The item on ${list(unknown)} is no longer in the catalogue.`);
  const seen = new Map<string, number>();
  const dupes = new Set<string>();
  for (const l of tally.lines) {
    const no = l.jointNo.trim().toLowerCase();
    if (!no) continue;
    if (seen.has(no)) dupes.add(l.jointNo.trim());
    seen.set(no, 1);
  }
  if (dupes.size)
    errors.push(`Joint number ${list([...dupes])} is in the tally twice.`);

  // Shoe and collar placement.
  const kinds = tally.lines.map((l) => l.kind);
  const shoes = kinds.flatMap((k, i) => (k === "shoe" ? [i] : []));
  const collars = kinds.flatMap((k, i) => (k === "collar" ? [i] : []));
  if (tally.lines.length) {
    if (!shoes.length)
      warnings.push(
        "No float shoe: it runs first, at the bottom of the string.",
      );
    else if (shoes.length > 1) warnings.push("More than one float shoe.");
    else if (shoes[0] !== 0)
      warnings.push(
        "The float shoe should be the first line: it goes in the hole first.",
      );
    if (!collars.length)
      warnings.push("No float collar: the cement plug lands on it.");
    else if (collars.length > 1) warnings.push("More than one float collar.");
    else if (shoes.length === 1) {
      const between = kinds
        .slice(shoes[0] + 1, collars[0])
        .filter((k) => k === "joint").length;
      if (collars[0] < shoes[0])
        warnings.push("The float collar is below the shoe.");
      else if (between > SHOE_TRACK_MAX_JOINTS) {
        warnings.push(
          `The float collar is ${plural(between, "joint")} above the shoe; a shoe track is usually 1 to ${SHOE_TRACK_MAX_JOINTS}.`,
        );
      }
    }
  }

  // Items: right kind, length in range, and enough at the well.
  const noItem: string[] = [];
  const wrongKind: string[] = [];
  const outOfRange: string[] = [];
  const used = new Map<string, number>();
  tally.lines.forEach((l, i) => {
    const item = l.itemId ? items.get(l.itemId) : undefined;
    if (!l.itemId && (l.kind === "joint" || l.kind === "pup"))
      noItem.push(at(i));
    if (!item) return;
    used.set(item.id, (used.get(item.id) ?? 0) + 1);
    if (!KIND_TYPES[l.kind].includes(item.type)) wrongKind.push(at(i));
    const range =
      l.kind === "joint" && item.range
        ? RANGE_FT[item.type]?.[item.range]
        : undefined;
    if (
      range &&
      valid(l.lengthFt) &&
      (l.lengthFt < range[0] - RANGE_SLACK_FT ||
        l.lengthFt > range[1] + RANGE_SLACK_FT)
    ) {
      outOfRange.push(
        `${at(i)} (${l.lengthFt} ft, ${item.range} is ${range[0]} to ${range[1]})`,
      );
    }
  });
  if (noItem.length)
    warnings.push(
      `Choose the item for ${list(noItem)}: without one it can't come off stock when the string is run.`,
    );
  if (wrongKind.length)
    warnings.push(
      `The item on ${list(wrongKind)} doesn't match its kind of line.`,
    );
  if (outOfRange.length)
    warnings.push(`Check the length of ${list(outOfRange)}.`);
  if (ctx.wellStock) {
    for (const [itemId, n] of used) {
      const held = ctx.wellStock
        .filter((s) => s.itemId === itemId)
        .reduce((s, l) => s + l.joints, 0);
      if (n > held) {
        warnings.push(
          `The tally uses ${n} of ${items.get(itemId)!.standardName}; ${ctx.wellName ?? "the well"} holds ${held}. Record the transfer to the well first.`,
        );
      }
    }
  }

  const s = summarise(tally);
  if (s.leftToRunFt !== null && s.leftToRunFt < 0 && badLength.length === 0) {
    warnings.push(
      `The string is ${Math.abs(s.leftToRunFt).toFixed(2)} ft too long for the hanger depth: take a joint out or space out with pups.`,
    );
  }
  return { errors, warnings };
}

/** What marking the tally as run takes off the well's stock: one piece per line, by item. */
export function runUsage(
  tally: TallyInput,
): { itemId: string; joints: number; lengthFt: number }[] {
  const by = new Map<
    string,
    { itemId: string; joints: number; lengthFt: number }
  >();
  for (const l of tally.lines) {
    if (!l.itemId) continue;
    const u = by.get(l.itemId) ?? { itemId: l.itemId, joints: 0, lengthFt: 0 };
    u.joints += 1;
    u.lengthFt = round2(u.lengthFt + (valid(l.lengthFt) ? l.lengthFt : 0));
    by.set(l.itemId, u);
  }
  return [...by.values()];
}

/** Why a tally can't be marked as run yet; empty when it can. */
export function runBlockers(tally: TallyInput, check: TallyCheck): string[] {
  const out = [...check.errors];
  if (!tally.lines.length) out.push("The tally has no lines.");
  const noItem = tally.lines.flatMap((l, i) =>
    !l.itemId && (l.kind === "joint" || l.kind === "pup")
      ? [lineLabel(l, i + 1)]
      : [],
  );
  if (noItem.length) out.push(`Choose the item for ${list(noItem)} first.`);
  return out;
}

/** The next joint number: one more than the highest number so far, else 1. */
export function nextJointNo(lines: TallyLineInput[]): string {
  const numbers = lines
    .map((l) => Number(l.jointNo.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
  return String(numbers.length ? Math.max(...numbers) + 1 : 1);
}

/** Moves the line at `from` by `by` places (−1 up the running order, +1 down), clamped to the ends. */
export function moveLine<T>(lines: T[], from: number, by: number): T[] {
  const to = Math.min(lines.length - 1, Math.max(0, from + by));
  if (to === from || from < 0 || from >= lines.length) return lines;
  const next = [...lines];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}
