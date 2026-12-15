/**
 * Bringing in the current stock sheet. Each row becomes an opening-stock
 * correction at its location; items and locations are matched by name, or
 * created (new items go through the catalogue's checks and may land in the
 * cleanup list). Pure: no React, no Supabase.
 */
import { parseCsv } from "@/lib/drilling/reportImport";
import {
  API_GRADES,
  API_TUBING_OD,
  checkItem,
  ITEM_TYPES,
  nameKey,
  normaliseGrade,
  parseOd,
  PIPE_RANGES,
  standardName,
  type Item,
  type ItemInput,
  type ItemType,
  type PipeRange,
} from "./items";
import { stockAt, type Location, type StockLevel } from "./stock";

export const STOCK_CSV_TEMPLATE = [
  "item,size,weight,grade,connection,range,location,joints,length_ft",
  ",9-5/8,47,L80,BTC,R3,Onne yard,120,4980.5",
  '9-5/8" 47# L-80 BTC R3,,,,,,Demo-7,24,',
  "Mixed 13-3/8 from Rig 7,,,,,,Onne yard,6,",
].join("\n");

const ALIASES = {
  item: ["item", "description", "material", "item description"],
  type: ["type", "item type"],
  size: ["size", "od", "od in", "od (in)", "size in"],
  weight: ["weight", "weight lb/ft", "wt", "lb/ft", "ppf", "weight (lb/ft)"],
  grade: ["grade"],
  connection: ["connection", "thread", "conn"],
  range: ["range", "rng"],
  location: ["location", "yard", "where", "site"],
  joints: ["joints", "jts", "qty", "quantity", "no of joints"],
  length: [
    "length",
    "length ft",
    "length_ft",
    "footage",
    "length (ft)",
    "total length",
  ],
} as const;
type Column = keyof typeof ALIASES;
const words = (h: string) =>
  h.toLowerCase().replace(/_/g, " ").replace(/\s+/g, " ").trim();

const CONNECTIONS = ["STC", "LTC", "BTC", "EUE", "NUE"];

/**
 * Reads an item written in one cell, as old sheets do:
 * 9-5/8" 47# L-80 BTC R3 · 3-1/2 9.2ppf N80 EUE tubing · 13 3/8in 68 lb/ft K55 BTC.
 * Null when the size and weight can't both be read.
 */
export function parseItemText(text: string): ItemInput | null {
  const s = text.trim();
  const odMatch = s.match(
    /^(\d+(?:[-\s]\d+\/\d+)?(?:\.\d+)?)\s*(?:"|″|in\b|inch\b)?/i,
  );
  if (!odMatch) return null;
  const odIn = parseOd(odMatch[1]);
  const rest = s.slice(odMatch[0].length);
  const weightMatch = rest.match(
    /(\d+(?:\.\d+)?)\s*(?:#|lbs?\/ft|lb\/ft|ppf|lbs?\b)/i,
  );
  if (odIn === null || !weightMatch) return null;
  const tokens = rest
    .replace(weightMatch[0], " ")
    .split(/[\s,]+/)
    .filter(Boolean);
  const grade =
    tokens
      .map(normaliseGrade)
      .find((t) => (API_GRADES as readonly string[]).includes(t)) ?? "";
  const connection =
    tokens.map((t) => t.toUpperCase()).find((t) => CONNECTIONS.includes(t)) ??
    "";
  const range = (tokens
    .map((t) => t.toUpperCase())
    .find((t) => (PIPE_RANGES as readonly string[]).includes(t)) ?? "") as
    PipeRange | "";
  const lower = s.toLowerCase();
  const type: ItemType = /\bpup/.test(lower)
    ? "pup"
    : /\btubing\b/.test(lower)
      ? "tubing"
      : /\bcasing\b/.test(lower)
        ? "casing"
        : guessType(odIn);
  return {
    type,
    odIn,
    weightLbft: Number(weightMatch[1]),
    grade,
    connection,
    range,
    description: "",
  };
}

/** Without a type: tubing sizes up to 4-1/2" are tubing, the rest casing. */
const guessType = (odIn: number): ItemType =>
  odIn < 4.5 && API_TUBING_OD.some((d) => Math.abs(d - odIn) < 0.002)
    ? "tubing"
    : "casing";

export interface StockImportRow {
  row: number;
  /** The catalogue item, or the one this import will add. */
  itemId: string | null;
  item: ItemInput;
  itemName: string;
  /** The location, or the one this import will add (a yard, or a well's location). */
  locationId: string | null;
  locationName: string;
  newLocationWellId: string | null;
  joints: number;
  lengthFt: number | null;
  warnings: string[];
}

export interface StockImportPlan {
  rows: StockImportRow[];
  /** Rows that can't be imported, with why. */
  errors: string[];
  newItems: string[];
  newLocations: string[];
}

const toNumber = (raw: string): number | null => {
  const cleaned = raw.replace(/[\s,]/g, "");
  if (cleaned === "") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : Number.NaN;
};

/**
 * Reads a pasted or uploaded stock sheet against the catalogue and locations.
 * defaultLocationId is used for rows with no location column or cell.
 */
export function planStockImport(
  text: string,
  ctx: {
    items: Item[];
    locations: Location[];
    wells: { id: string; name: string }[];
    levels: StockLevel[];
    defaultLocationId: string | null;
  },
): StockImportPlan {
  const plan: StockImportPlan = {
    rows: [],
    errors: [],
    newItems: [],
    newLocations: [],
  };
  const rows = parseCsv(text).filter((r) => r.some((c) => c !== ""));
  if (rows.length < 2)
    return {
      ...plan,
      errors: ["Paste a header row and at least one line of stock."],
    };
  const header = rows[0].map(words);
  const index = Object.fromEntries(
    (Object.keys(ALIASES) as Column[]).map((k) => [
      k,
      header.findIndex((h) => (ALIASES[k] as readonly string[]).includes(h)),
    ]),
  ) as Record<Column, number>;
  if (index.joints < 0)
    return { ...plan, errors: ["The header needs a joints column."] };
  if (index.item < 0 && index.size < 0)
    return {
      ...plan,
      errors: [
        "The header needs an item column, or size, weight, grade and connection columns.",
      ],
    };
  if (index.location < 0 && !ctx.defaultLocationId)
    return {
      ...plan,
      errors: ["The sheet has no location column: choose where this stock is."],
    };

  const catalogue = new Map(ctx.items.map((i) => [nameKey(i.standardName), i]));
  const added = new Map<string, ItemInput>();
  const places = new Map(ctx.locations.map((l) => [nameKey(l.name), l]));
  const wellByName = new Map(ctx.wells.map((w) => [nameKey(w.name), w]));
  const newPlaces = new Map<string, { name: string; wellId: string | null }>();

  rows.slice(1).forEach((r, i) => {
    const n = i + 2;
    const cell = (k: Column) =>
      index[k] >= 0 ? (r[index[k]] ?? "").trim() : "";
    const fail = (why: string) => plan.errors.push(`Row ${n}: ${why}`);

    // The item: from its own columns, else read from one cell, else free text.
    let item: ItemInput | null = null;
    if (cell("size")) {
      const odIn = parseOd(cell("size"));
      const weight = toNumber(cell("weight"));
      if (odIn === null)
        return fail(`"${cell("size")}" isn't a size (use 9-5/8 or 9.625).`);
      if (Number.isNaN(weight))
        return fail(`"${cell("weight")}" isn't a weight.`);
      const typed = cell("type").toLowerCase().replace("pup joint", "pup");
      const range = cell("range").toUpperCase();
      item = {
        type: (ITEM_TYPES as readonly string[]).includes(typed)
          ? (typed as ItemType)
          : guessType(odIn),
        odIn,
        weightLbft: weight,
        grade: cell("grade"),
        connection: cell("connection"),
        range: (PIPE_RANGES as readonly string[]).includes(range)
          ? (range as PipeRange)
          : "",
        description: "",
      };
    } else if (cell("item")) {
      const named = catalogue.get(nameKey(cell("item")));
      item = named ??
        parseItemText(cell("item")) ?? {
          type: "casing",
          odIn: null,
          weightLbft: null,
          grade: "",
          connection: "",
          range: "",
          description: cell("item"),
        };
    } else return fail("no item.");

    const itemName = standardName(item);
    const known = catalogue.get(nameKey(itemName));
    const warnings: string[] = [];
    if (!known && !added.has(nameKey(itemName))) {
      added.set(nameKey(itemName), item);
      plan.newItems.push(itemName);
    }
    if (!known)
      warnings.push(...checkItem(item).warnings.map((w) => `New item: ${w}`));

    // The location: by name, a well's name, or a new yard.
    const placeName = cell("location");
    let locationId: string | null = null;
    let locationName = "";
    let newLocationWellId: string | null = null;
    if (!placeName) {
      const d = ctx.locations.find((l) => l.id === ctx.defaultLocationId);
      if (!d) return fail("no location.");
      locationId = d.id;
      locationName = d.name;
    } else {
      const loc =
        places.get(nameKey(placeName)) ??
        ctx.locations.find(
          (l) =>
            l.wellId && wellByName.get(nameKey(placeName))?.id === l.wellId,
        );
      if (loc) {
        locationId = loc.id;
        locationName = loc.name;
      } else {
        const well = wellByName.get(nameKey(placeName));
        locationName = well?.name ?? placeName;
        newLocationWellId = well?.id ?? null;
        if (!newPlaces.has(nameKey(locationName))) {
          newPlaces.set(nameKey(locationName), {
            name: locationName,
            wellId: newLocationWellId,
          });
          plan.newLocations.push(
            well ? `${locationName} (well)` : `${locationName} (yard)`,
          );
        }
      }
    }

    const joints = toNumber(cell("joints"));
    const lengthFt = toNumber(cell("length"));
    if (
      joints === null ||
      Number.isNaN(joints) ||
      !Number.isInteger(joints) ||
      joints < 0
    )
      return fail(`"${cell("joints")}" isn't a number of joints.`);
    if (Number.isNaN(lengthFt) || (lengthFt !== null && lengthFt < 0))
      return fail(`"${cell("length")}" isn't a length in feet.`);
    if (joints === 0 && !lengthFt) return fail("no joints or length.");

    if (known && locationId) {
      const held = stockAt(ctx.levels, known.id, locationId);
      if (held.joints)
        warnings.push(
          `${locationName} already holds ${held.joints} joints of this item; this adds ${joints}.`,
        );
    }
    plan.rows.push({
      row: n,
      itemId: known?.id ?? null,
      item,
      itemName,
      locationId,
      locationName,
      newLocationWellId,
      joints,
      lengthFt,
      warnings,
    });
  });
  return plan;
}
