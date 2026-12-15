/**
 * Imports past daily reports from a CSV file (or cells pasted from Excel), so
 * a well already being drilled can start with its history.
 *
 * One row per activity line. The report fields (depth, mud, BHA, remarks)
 * are read from the first row of each date; later rows may leave them blank.
 *
 *   date,depth_ft,from,to,code,description,npt_cause,vendor,mud_ppg,losses_bbl,bit_bha,remarks
 *   2027-01-11,1200,06:00,14:00,drilling,Drill 17-1/2" hole,,,9.2,,PDC #1,
 *   2027-01-11,,14:00,16:30,npt,Top drive repair,equipment,Atlas,,,,
 *
 * Dates are YYYY-MM-DD or DD/MM/YYYY. Times are HH:MM (H:MM and HH:MM:SS are
 * tidied). Codes and causes are matched without regard to case.
 */
import type { LineInput, ReportInput } from "./dailyReport";
import { ACTIVITY_CODES, NPT_CATEGORIES, type ActivityCode, type NptCategory } from "./types";

export const REPORT_CSV_TEMPLATE = [
  "date,depth_ft,from,to,code,description,npt_cause,vendor,mud_ppg,losses_bbl,bit_bha,remarks",
  "2027-01-11,1200,06:00,14:00,drilling,Drill 17-1/2in hole 0-1200 ft,,,9.2,,17-1/2in PDC,",
  "2027-01-11,,14:00,16:30,npt,Top drive repair,equipment,Atlas Rig Services,,,,",
  "2027-01-11,,16:30,06:00,tripping,POOH for BHA change,,,,,,Good hole condition",
].join("\n");

/**
 * Splits CSV text into rows of cells: commas, semicolons or tabs; quoted cells may hold them.
 * A quote opens a quoted cell only at the cell's start, so an inch mark (9-5/8" casing) is text.
 */
export function parseCsv(text: string): string[][] {
  const delimiter = text.includes("\t") ? "\t" : (text.split(/\r?\n/)[0].match(/;/g)?.length ?? 0) > (text.split(/\r?\n/)[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((r) => r.map((c) => c.trim()));
}

const COLUMNS = {
  date: ["date", "report_date", "report date"],
  depth: ["depth_ft", "depth", "depth 06:00", "depth_0600_ft", "depth (ft)"],
  from: ["from", "from_time", "start"],
  to: ["to", "to_time", "end"],
  code: ["code", "activity", "activity_code"],
  description: ["description", "details", "operation"],
  cause: ["npt_cause", "cause", "npt category", "category"],
  vendor: ["vendor", "contractor"],
  mud: ["mud_ppg", "mud weight", "mud_weight_ppg", "mw"],
  losses: ["losses_bbl", "losses"],
  bha: ["bit_bha", "bha", "bit / bha"],
  remarks: ["remarks", "comments"],
} as const;
type Column = keyof typeof COLUMNS;

/** "2026-12-14" or "14/12/2026" (day first) → "2026-12-14"; null for anything else. */
export function toIsoDate(raw: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const m = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const [, d, mo, y] = m;
  const iso = `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const check = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(check.getTime()) && check.toISOString().startsWith(iso) ? iso : null;
}

function toTime(raw: string): string {
  const m = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : raw;
}

const toNumber = (raw: string): number | null => {
  const cleaned = raw.replace(/[\s,]/g, "");
  if (cleaned === "") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : Number.NaN;
};

export interface ImportedReports {
  /** One per date, in date order, lines in file order. */
  reports: ReportInput[];
  /** Problems with the file itself, by row number; those rows are skipped. */
  errors: string[];
}

export function parseReportsCsv(text: string, newId: () => string): ImportedReports {
  const rows = parseCsv(text.trim()).filter((r) => r.some((c) => c !== ""));
  if (rows.length < 2) return { reports: [], errors: ["The file needs a header row and at least one line."] };

  const header = rows[0].map((h) => h.toLowerCase().trim());
  const index = {} as Record<Column, number>;
  for (const [key, names] of Object.entries(COLUMNS) as [Column, readonly string[]][]) {
    index[key] = header.findIndex((h) => names.includes(h));
  }
  const missing = (["date", "from", "to", "code"] as Column[]).filter((k) => index[k] < 0);
  if (missing.length) {
    return { reports: [], errors: [`Missing column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}.`] };
  }
  const cell = (row: string[], key: Column) => (index[key] >= 0 ? (row[index[key]] ?? "") : "");

  const errors: string[] = [];
  const byDate = new Map<string, ReportInput>();
  rows.slice(1).forEach((row, i) => {
    const rowNo = i + 2;
    const date = toIsoDate(cell(row, "date"));
    if (!date) {
      errors.push(`Row ${rowNo}: "${cell(row, "date")}" is not a date (use YYYY-MM-DD or DD/MM/YYYY).`);
      return;
    }
    const code = cell(row, "code").toLowerCase() as ActivityCode;
    if (!ACTIVITY_CODES.includes(code)) {
      errors.push(`Row ${rowNo}: unknown code "${cell(row, "code")}" (use ${ACTIVITY_CODES.join(", ")}).`);
      return;
    }
    const causeRaw = cell(row, "cause").toLowerCase();
    const cause = (NPT_CATEGORIES as readonly string[]).includes(causeRaw) ? (causeRaw as NptCategory) : null;
    if (causeRaw && !cause) {
      errors.push(`Row ${rowNo}: unknown NPT cause "${cell(row, "cause")}" (use ${NPT_CATEGORIES.join(", ")}).`);
      return;
    }

    let report = byDate.get(date);
    if (!report) {
      report = {
        id: newId(),
        reportDate: date,
        depth0600Ft: toNumber(cell(row, "depth")) ?? Number.NaN,
        sectionId: null,
        mudWeightPpg: toNumber(cell(row, "mud")),
        lossesBbl: toNumber(cell(row, "losses")),
        bitBha: cell(row, "bha"),
        remarks: cell(row, "remarks"),
        lines: [],
      };
      byDate.set(date, report);
    } else if (cell(row, "remarks")) {
      report.remarks = [report.remarks, cell(row, "remarks")].filter(Boolean).join(" ");
    }
    const line: LineInput = {
      fromTime: toTime(cell(row, "from")),
      toTime: toTime(cell(row, "to")),
      code,
      description: cell(row, "description"),
      nptCategory: code === "npt" ? cause : null,
      vendor: code === "npt" ? cell(row, "vendor") : "",
    };
    report.lines.push(line);
  });

  const reports = [...byDate.values()].sort((a, b) => a.reportDate.localeCompare(b.reportDate));
  return { reports, errors };
}
