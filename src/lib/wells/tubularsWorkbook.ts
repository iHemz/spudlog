/**
 * Pipe workbooks: the company's stock with needs and shortages, and one
 * running tally with its depths. Numbers come from the same functions as
 * the screens.
 */
import * as XLSX from "xlsx";
import { formatInches } from "@/lib/format";
import { ITEM_TYPE_LABELS, type Item } from "@/lib/tubulars/items";
import { coverage, shortages, type StringNeed } from "@/lib/tubulars/needs";
import {
  LOCATION_KIND_LABELS,
  MOVEMENT_LABELS,
  stockLevels,
  type Location,
  type Movement,
} from "@/lib/tubulars/stock";
import {
  checkTally,
  LINE_KIND_LABELS,
  summarise,
  type Tally,
} from "@/lib/tubulars/tally";

type Cell = string | number | null;
const sheet = (rows: Cell[][], widths: number[]) => {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = widths.map((wch) => ({ wch }));
  return ws;
};
const safe = (name: string, fallback: string) =>
  name.replace(/[^\w .-]+/g, "").trim() || fallback;

export interface StockInputs {
  items: Item[];
  locations: Location[];
  movements: Movement[];
  needs: StringNeed[];
  wells: { id: string; name: string }[];
  sections: { id: string; sizeIn: number; endFt: number }[];
}

export function stockWorkbook(
  input: StockInputs,
  companyName: string,
  today: string,
): XLSX.WorkBook {
  const { items, locations, movements, needs, wells } = input;
  const levels = stockLevels(movements);
  const rows = coverage(needs, { locations, levels, movements });
  const short = shortages(rows, { locations, levels });
  const item = new Map(items.map((i) => [i.id, i]));
  const place = new Map(locations.map((l) => [l.id, l]));
  const well = new Map(wells.map((w) => [w.id, w.name]));
  const section = new Map(input.sections.map((s) => [s.id, s]));
  const name = (id: string) => item.get(id)?.standardName ?? "Unknown item";
  const wb = XLSX.utils.book_new();
  const add = (title: string, data: Cell[][], widths: number[]) =>
    XLSX.utils.book_append_sheet(wb, sheet(data, widths), title);

  const order = { yard: 0, well: 1, vendor: 2 } as const;
  add(
    "Stock",
    [
      [`${companyName} pipe stock`, `as at ${today}`],
      [],
      ["Item", "Type", "Location", "Kind", "Joints", "Length (ft)"],
      ...levels
        .map((l) => ({ l, loc: place.get(l.locationId) }))
        .sort(
          (a, b) =>
            name(a.l.itemId).localeCompare(name(b.l.itemId)) ||
            order[a.loc?.kind ?? "yard"] - order[b.loc?.kind ?? "yard"],
        )
        .map(({ l, loc }) => [
          name(l.itemId),
          ITEM_TYPE_LABELS[item.get(l.itemId)?.type ?? "casing"],
          loc?.name ?? "Unknown",
          loc ? LOCATION_KIND_LABELS[loc.kind] : "",
          l.joints,
          l.lengthKnown ? l.lengthFt : null,
        ]),
    ],
    [44, 12, 26, 8, 8, 12],
  );
  add(
    "Shortages",
    [
      ["Item", "Wells still need", "By well", "In yards", "To order"],
      ...short.map((s) => [
        name(s.itemId),
        s.toSupply,
        s.byWell
          .map((b) => `${well.get(b.wellId) ?? "?"} ${b.joints}`)
          .join(", "),
        s.inYards,
        s.shortBy,
      ]),
    ],
    [44, 16, 30, 10, 10],
  );
  add(
    "Needs",
    [
      ["Well", "Section", "Item", "Needed", "At well", "Run", "To send"],
      ...rows.flatMap((r) =>
        r.needs.map((n, i) => {
          const s = n.sectionId ? section.get(n.sectionId) : undefined;
          // Coverage is per well and item: shown once, on the first of its needs.
          return [
            well.get(r.wellId) ?? "?",
            s
              ? `${formatInches(s.sizeIn)} hole to ${s.endFt} ft`
              : "Whole well",
            name(r.itemId),
            n.jointsNeeded,
            i === 0 ? r.atWell : null,
            i === 0 ? r.run : null,
            i === 0 ? r.toSupply : null,
          ];
        }),
      ),
    ],
    [16, 22, 44, 8, 8, 6, 8],
  );
  add(
    "Movements",
    [
      [
        "Date",
        "Kind",
        "Item",
        "From",
        "To",
        "Joints",
        "Length (ft)",
        "Reference",
        "Note",
      ],
      ...movements.map((m) => [
        m.movedOn,
        MOVEMENT_LABELS[m.kind],
        name(m.itemId),
        m.fromLocationId ? (place.get(m.fromLocationId)?.name ?? "?") : "",
        m.toLocationId ? (place.get(m.toLocationId)?.name ?? "?") : "",
        m.joints,
        m.lengthFt,
        m.reference,
        m.note,
      ]),
    ],
    [11, 12, 44, 22, 22, 7, 11, 14, 30],
  );
  return wb;
}

export const stockExportFileName = (companyName: string, today: string) =>
  `${safe(companyName, "company")} pipe stock ${today}.xlsx`;

export function tallyWorkbook(
  tally: Tally,
  ctx: { items: Item[]; wellName: string; companyName: string },
): XLSX.WorkBook {
  const s = summarise(tally);
  const check = checkTally(tally, { items: ctx.items });
  const item = new Map(ctx.items.map((i) => [i.id, i.standardName]));
  const wb = XLSX.utils.book_new();
  const add = (title: string, data: Cell[][], widths: number[]) =>
    XLSX.utils.book_append_sheet(wb, sheet(data, widths), title);
  add(
    "Summary",
    [
      ["Company", ctx.companyName],
      ["Well", ctx.wellName],
      ["String", tally.stringName],
      ["Status", tally.status === "run" ? `Run on ${tally.runOn}` : "Draft"],
      ["Target shoe (ft)", tally.targetShoeFt],
      ["Hanger (ft)", tally.targetHangerFt],
      ["RKB elevation (ft)", tally.rkbElevationFt],
      ["Total length (ft)", s.totalFt],
      ["Joints", s.joints],
      ["Pups", s.pups],
      ["Float collar (ft)", s.collarFt],
      ["Top of string (ft)", s.topOfStringFt],
      ["Left to run (ft)", s.leftToRunFt],
    ],
    [20, 40],
  );
  add(
    "Tally",
    [
      [
        "Position",
        "Kind",
        "Joint no.",
        "Item",
        "Length (ft)",
        "Cumulative (ft)",
        "Top (ft)",
        "Bottom (ft)",
        "Note",
      ],
      ...s.rows.map((r) => [
        r.position,
        LINE_KIND_LABELS[r.line.kind],
        r.line.jointNo,
        r.line.itemId ? (item.get(r.line.itemId) ?? "Unknown item") : "",
        r.line.lengthFt,
        r.cumulativeFt,
        r.topFt,
        r.bottomFt,
        r.line.note,
      ]),
    ],
    [9, 12, 9, 44, 11, 14, 11, 11, 30],
  );
  add(
    "Checks",
    [
      ["Severity", "Check"],
      ...check.errors.map((e) => ["Error", e]),
      ...check.warnings.map((w) => ["Warning", w]),
    ],
    [10, 100],
  );
  return wb;
}

export const tallyExportFileName = (wellName: string, stringName: string) =>
  `${safe(wellName, "well")} ${safe(stringName.replace(/"/g, " in").replace(/\//g, "_"), "tally")} tally.xlsx`;

/** The .xlsx response for a workbook. */
export function xlsxResponse(
  wb: XLSX.WorkBook,
  name: string,
  cache = "private, no-store",
): Response {
  const bytes: Buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": cache,
    },
  });
}
