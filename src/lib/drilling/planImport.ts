/**
 * Parses a planned days-vs-depth curve pasted from Excel or a CSV file.
 * Excel pastes tab-separated cells; CSV uses commas or semicolons. A header row
 * and thousands separators ("9,500" inside quotes, or "9 500") are tolerated.
 */
import type { PlanPoint } from "./types";

export interface PlanImportResult {
  points: PlanPoint[];
  /** One message per rejected line, with its 1-based line number. */
  errors: string[];
}

function splitCells(line: string): string[] {
  if (line.includes("\t")) return line.split("\t");
  // Commas or semicolons, ignoring separators inside double quotes.
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if ((ch === "," || ch === ";") && !quoted) {
      cells.push(cell);
      cell = "";
    } else cell += ch;
  }
  cells.push(cell);
  return cells;
}

function toNumber(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const cleaned = raw.trim().replace(/[\s,'"]/g, "");
  if (cleaned === "") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function parsePlan(text: string): PlanImportResult {
  const points: PlanPoint[] = [];
  const errors: string[] = [];
  const seenDays = new Set<number>();

  text.split(/\r?\n/).forEach((rawLine, index) => {
    const lineNo = index + 1;
    const line = rawLine.trim();
    if (!line) return;
    const [dayCell, depthCell] = splitCells(line);
    const day = toNumber(dayCell);
    const depth = toNumber(depthCell);

    if (day === null || depth === null) {
      // A non-numeric first line is a header, not an error.
      if (points.length === 0 && errors.length === 0 && day === null) return;
      errors.push(`Line ${lineNo}: expected "day, depth" but got "${line}"`);
      return;
    }
    if (day < 0 || depth < 0) {
      errors.push(`Line ${lineNo}: day and depth cannot be negative`);
      return;
    }
    if (seenDays.has(day)) {
      errors.push(`Line ${lineNo}: day ${day} appears twice`);
      return;
    }
    seenDays.add(day);
    points.push({ day, plannedDepthFt: depth });
  });

  points.sort((a, b) => a.day - b.day);
  for (let i = 1; i < points.length; i++) {
    if (points[i].plannedDepthFt < points[i - 1].plannedDepthFt) {
      errors.push(
        `Day ${points[i].day}: planned depth ${points[i].plannedDepthFt} ft is shallower than day ${points[i - 1].day}`,
      );
    }
  }
  return { points, errors };
}
