/**
 * The OCTG item catalogue: one standard name per kind of pipe or accessory,
 * and the checks that keep the catalogue clean. Pure: no React, no Supabase.
 *
 * Duplicates block entry. Doubtful values (a wall too thin to be pipe, a grade
 * API 5CT doesn't list, a size that isn't standard) only warn, so entry is
 * never blocked when a check is wrong; warned items make the cleanup backlog.
 */
import { formatInches } from "@/lib/format";

export const ITEM_TYPES = [
  "casing",
  "tubing",
  "pup",
  "crossover",
  "accessory",
] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

export const ITEM_TYPE_LABELS: Record<ItemType, string> = {
  casing: "Casing",
  tubing: "Tubing",
  pup: "Pup joint",
  crossover: "Crossover",
  accessory: "Accessory",
};

export const PIPE_RANGES = ["R1", "R2", "R3"] as const;
export type PipeRange = (typeof PIPE_RANGES)[number];

export interface ItemInput {
  type: ItemType;
  odIn: number | null;
  weightLbft: number | null;
  grade: string;
  connection: string;
  range: PipeRange | "";
  /** Free text: the accessory ("float shoe"), a pup's length, or the whole item when nothing else is known. */
  description: string;
}

export interface Item extends ItemInput {
  id: string;
  standardName: string;
}

/** API 5CT grades. Others (proprietary or sour-service variants) warn, they don't block. */
export const API_GRADES = [
  "H40",
  "J55",
  "K55",
  "M65",
  "N80",
  "L80",
  "C90",
  "R95",
  "T95",
  "C110",
  "P110",
  "Q125",
] as const;

/** API 5CT outside diameters, in inches. */
export const API_CASING_OD = [
  4.5, 5, 5.5, 6.625, 7, 7.625, 7.75, 8.625, 9.625, 10.75, 11.75, 13.375, 16,
  18.625, 20,
] as const;
export const API_TUBING_OD = [
  1.05, 1.315, 1.66, 1.9, 2.063, 2.375, 2.875, 3.5, 4, 4.5,
] as const;

/** Connections written in capitals however they're typed. */
const API_CONNECTIONS = ["STC", "LTC", "BTC", "EUE", "NUE", "IJ", "XL"];

const near = (a: number, b: number) => Math.abs(a - b) < 0.002;

/**
 * Sizes the way the rack is marked: 9-5/8, 9 5/8, 9.625, 13-3/8", 20 in.
 * Returns null for anything else.
 */
export function parseOd(text: string): number | null {
  const s = text
    .trim()
    .replace(/(″|"|in(ches)?)$/i, "")
    .trim();
  if (!s) return null;
  const mixed = s.match(/^(\d+)(?:[-\s]+(\d+)\/(\d+))?$/);
  if (mixed) {
    const [, whole, num, den] = mixed;
    if (!num) return Number(whole);
    if (Number(den) === 0 || Number(num) >= Number(den)) return null;
    return Number(whole) + Number(num) / Number(den);
  }
  const fraction = s.match(/^(\d+)\/(\d+)$/);
  if (fraction)
    return Number(fraction[2]) === 0
      ? null
      : Number(fraction[1]) / Number(fraction[2]);
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** "l-80", "L 80" → "L80"; "p110" → "P110"; anything not API stays as typed, trimmed. */
export function normaliseGrade(grade: string): string {
  const compact = grade
    .trim()
    .replace(/[\s-]+/g, "")
    .toUpperCase();
  return (API_GRADES as readonly string[]).includes(compact)
    ? compact
    : grade.trim().replace(/\s+/g, " ");
}

/** "btc" → "BTC"; a premium connection keeps its own spelling, spaces tidied. */
export function normaliseConnection(connection: string): string {
  const tidy = connection.trim().replace(/\s+/g, " ");
  return API_CONNECTIONS.includes(tidy.toUpperCase())
    ? tidy.toUpperCase()
    : tidy;
}

const weightText = (w: number) => `${Number(w.toFixed(2))} lb/ft`;

/** The item tidied: grade and connection spelled one way, text trimmed. */
export function normaliseItem(input: ItemInput): ItemInput {
  return {
    ...input,
    grade: normaliseGrade(input.grade),
    connection: normaliseConnection(input.connection),
    description: input.description.trim().replace(/\s+/g, " "),
  };
}

/**
 * One name per item, the same however it was typed:
 * 9-5/8" 47 lb/ft L80 BTC casing, R3 · 9-5/8" 47 lb/ft L80 BTC pup joint, 10 ft ·
 * 9-5/8" BTC float shoe. With no size it's the free-text description.
 */
export function standardName(raw: ItemInput): string {
  const i = normaliseItem(raw);
  if (i.odIn === null) return i.description;
  const size = formatInches(i.odIn);
  const spec = [
    size,
    i.weightLbft !== null ? weightText(i.weightLbft) : "",
    i.grade,
    i.connection,
  ]
    .filter(Boolean)
    .join(" ");
  switch (i.type) {
    case "casing":
    case "tubing":
      return [`${spec} ${i.type}`, i.range, i.description]
        .filter(Boolean)
        .join(", ");
    case "pup":
      return [`${spec} pup joint`, i.description].filter(Boolean).join(", ");
    case "crossover":
      return [`${spec} crossover`, i.description].filter(Boolean).join(", ");
    case "accessory":
      return `${spec} ${i.description || "accessory"}`;
  }
}

/** Comparison key for duplicates: case, spacing and the inch mark don't matter. */
export const nameKey = (name: string) =>
  name.toLowerCase().replace(/[″"]/g, "").replace(/\s+/g, " ").trim();

/**
 * Wall thickness implied by a weight: w = 10.69 (D − t) t lb/ft for steel
 * plain-end pipe. Nominal weights include the couplings, so this runs about
 * 0.01" thick: close enough to tell pipe from a typing slip. Null when no
 * wall gives that weight (heavier than a solid bar).
 */
export function wallFromWeight(
  odIn: number,
  weightLbft: number,
): number | null {
  const disc = odIn * odIn - (4 * weightLbft) / 10.69;
  return disc < 0 ? null : (odIn - Math.sqrt(disc)) / 2;
}

/** API pipe runs to about 46 diameters per wall at its thinnest; past 70 it isn't pipe. */
const MAX_D_OVER_T = 70;
/** Thicker than a quarter of the diameter isn't pipe either. */
const MAX_T_OVER_D = 0.25;

export interface ItemCheck {
  /** Block saving. */
  errors: string[];
  /** Saved, but listed in the cleanup backlog. */
  warnings: string[];
}

const isPipe = (t: ItemType) => t === "casing" || t === "tubing" || t === "pup";

/** Checks one item against the rules and the rest of the catalogue (pass its own id to skip itself). */
export function checkItem(
  raw: ItemInput,
  catalogue: Pick<Item, "id" | "standardName">[] = [],
  selfId: string | null = null,
): ItemCheck {
  const i = normaliseItem(raw);
  const errors: string[] = [];
  const warnings: string[] = [];
  const name = standardName(i);

  if (!name) errors.push("Enter the size, or describe the item.");
  const twin = name
    ? catalogue.find(
        (c) => c.id !== selfId && nameKey(c.standardName) === nameKey(name),
      )
    : undefined;
  if (twin) errors.push(`${twin.standardName} is already in the catalogue.`);

  if (i.odIn === null) {
    if (name)
      warnings.push(
        "Free text: add the size, weight, grade and connection when you know them.",
      );
    return { errors, warnings };
  }

  const size = formatInches(i.odIn);
  if (isPipe(i.type)) {
    const missing = [
      i.weightLbft === null && "weight",
      !i.grade && "grade",
      !i.connection && "connection",
    ].filter(Boolean);
    if (missing.length)
      warnings.push(
        `No ${missing.join(", ").replace(/, ([^,]*)$/, " or $1")}.`,
      );
  }
  if (i.type === "casing" && !API_CASING_OD.some((d) => near(d, i.odIn!))) {
    warnings.push(
      API_TUBING_OD.some((d) => near(d, i.odIn!)) && i.odIn < 4.5
        ? `${size} is a tubing size, not casing.`
        : `${size} isn't an API casing size.`,
    );
  }
  if (i.type === "tubing" && !API_TUBING_OD.some((d) => near(d, i.odIn!))) {
    warnings.push(
      i.odIn > 4.5
        ? `${size} is larger than tubing: is it casing?`
        : `${size} isn't an API tubing size.`,
    );
  }
  if (i.weightLbft !== null) {
    const wall = wallFromWeight(i.odIn, i.weightLbft);
    if (wall === null || wall > i.odIn * MAX_T_OVER_D) {
      warnings.push(
        `${weightText(i.weightLbft)} is too heavy for ${size} pipe: check the size and the weight.`,
      );
    } else if (i.odIn / wall > MAX_D_OVER_T) {
      warnings.push(
        `${size} at ${weightText(i.weightLbft)} would have a ${wall.toFixed(2)}" wall, too thin for pipe: check the size and the weight.`,
      );
    }
  }
  if (i.grade && !(API_GRADES as readonly string[]).includes(i.grade)) {
    warnings.push(
      `${i.grade} isn't an API 5CT grade: check the spelling, or keep it if it's a proprietary grade.`,
    );
  }
  if (i.type === "accessory" && !i.description)
    warnings.push(
      "Say what the accessory is, such as float shoe or float collar.",
    );
  return { errors, warnings };
}

/** Items that need attention, with why: the cleanup backlog. */
export function cleanupBacklog(
  catalogue: Item[],
): { item: Item; warnings: string[] }[] {
  return catalogue
    .map((item) => ({
      item,
      warnings: checkItem(item, catalogue, item.id).warnings,
    }))
    .filter((x) => x.warnings.length > 0);
}
