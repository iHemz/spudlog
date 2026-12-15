/**
 * The AFE (Authorization for Expenditure): a well's approved budget by cost
 * bucket and, optionally, by hole section. Pure: parsing a pasted AFE,
 * checking it, and totalling it in naira.
 */
import { parseCsv } from "../drilling/reportImport";
import type { HoleSection } from "../drilling/types";

export const COST_BUCKETS = [
  "rig",
  "drilling_services",
  "mud",
  "cement",
  "casing_tubulars",
  "logistics",
  "security_community",
  "contingency",
  "other",
] as const;
export type CostBucket = (typeof COST_BUCKETS)[number];

export const BUCKET_LABELS: Record<CostBucket, string> = {
  rig: "Rig",
  drilling_services: "Drilling services",
  mud: "Mud",
  cement: "Cement",
  casing_tubulars: "Casing and tubulars",
  logistics: "Logistics",
  security_community: "Security and community",
  contingency: "Contingency",
  other: "Other",
};

export const CURRENCIES = ["NGN", "USD"] as const;
export type Currency = (typeof CURRENCIES)[number];

export interface AfeLine {
  bucket: CostBucket;
  sectionId: string | null;
  budgetAmount: number;
  currency: Currency;
}

/** Words an AFE sheet might use for each bucket (lower case, no punctuation). */
const BUCKET_ALIASES: Record<string, CostBucket> = {
  rig: "rig", "rig hire": "rig", "rig rate": "rig", "drilling rig": "rig",
  "drilling services": "drilling_services", services: "drilling_services", "directional drilling": "drilling_services",
  "mud logging": "drilling_services", mwd: "drilling_services", "mwd lwd": "drilling_services",
  mud: "mud", "drilling fluids": "mud", fluids: "mud", "mud and chemicals": "mud",
  cement: "cement", cementing: "cement",
  casing: "casing_tubulars", tubulars: "casing_tubulars", "casing and tubulars": "casing_tubulars", octg: "casing_tubulars",
  logistics: "logistics", transport: "logistics", "marine and logistics": "logistics", aviation: "logistics",
  security: "security_community", community: "security_community", "security and community": "security_community",
  contingency: "contingency",
  other: "other", miscellaneous: "other", misc: "other",
};

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function bucketFromText(text: string): CostBucket | null {
  const w = words(text);
  if ((COST_BUCKETS as readonly string[]).includes(w.replace(/ /g, "_"))) return w.replace(/ /g, "_") as CostBucket;
  return BUCKET_ALIASES[w] ?? null;
}

/** "12-1/4", "12 1/4\"", "12.25" → 12.25. */
export function inchesFromText(text: string): number | null {
  const t = text.replace(/["”in]/gi, " ").trim();
  const m = t.match(/^(\d+)(?:[\s-]+(\d+)\/(\d+))?$|^(\d+(?:\.\d+)?)$/);
  if (!m) return null;
  if (m[4]) return Number(m[4]);
  return Number(m[1]) + (m[2] ? Number(m[2]) / Number(m[3]) : 0);
}

/** "₦1,250,000", "$450,000.50", "1 250 000" → amount, and the currency the sign implies. */
export function moneyFromText(text: string): { amount: number; currency: Currency | null } | null {
  const t = text.trim();
  const currency: Currency | null = /\$|usd/i.test(t) ? "USD" : /₦|ngn|naira/i.test(t) ? "NGN" : null;
  const digits = t.replace(/usd|ngn|naira|[₦$,\s]/gi, "");
  if (!/^\d+(\.\d+)?$/.test(digits)) return null;
  return { amount: Number(digits), currency };
}

export interface ParsedAfe {
  lines: AfeLine[];
  errors: string[];
}

export const AFE_CSV_TEMPLATE = ["bucket,section,amount,currency", "Rig,,450000,USD", "Mud,12-1/4,85000000,NGN", "Contingency,,40000000,NGN"].join("\n");

/**
 * Reads an AFE pasted from Excel: one row per budget line with a bucket, an
 * optional hole section (bit size), an amount and an optional currency
 * (default naira, or from a ₦/$ sign). A header row is optional.
 */
export function parseAfeCsv(text: string, sections: HoleSection[]): ParsedAfe {
  const rows = parseCsv(text).filter((r) => r.some((c) => c.trim() !== ""));
  const errors: string[] = [];
  const lines: AfeLine[] = [];
  if (rows.length === 0) return { lines, errors: ["Paste at least one budget line."] };

  let cols = { bucket: 0, section: 1, amount: 2, currency: 3 };
  const header = rows[0].map(words);
  const HEADER_WORDS = ["bucket", "category", "item", "cost bucket", "description", "section", "hole section",
    "hole size", "hole", "amount", "budget", "budget amount", "value", "total", "currency", "ccy"];
  const hasHeader = header.some((h) => HEADER_WORDS.includes(h));
  if (hasHeader) {
    const find = (...names: string[]) => header.findIndex((h) => names.includes(h));
    cols = {
      bucket: find("bucket", "category", "item", "cost bucket", "description"),
      section: find("section", "hole section", "hole size", "hole"),
      amount: find("amount", "budget", "budget amount", "value", "total"),
      currency: find("currency", "ccy"),
    };
    if (cols.bucket < 0 || cols.amount < 0) {
      return { lines, errors: ["The header needs a bucket column and an amount column."] };
    }
  } else if (rows[0].length === 2) {
    cols = { bucket: 0, section: -1, amount: 1, currency: -1 };
  }

  rows.slice(hasHeader ? 1 : 0).forEach((row, i) => {
    const n = i + (hasHeader ? 2 : 1);
    const cell = (c: number) => (c >= 0 ? (row[c] ?? "").trim() : "");
    const bucket = bucketFromText(cell(cols.bucket));
    if (!bucket) {
      errors.push(`Row ${n}: "${cell(cols.bucket)}" isn't a cost bucket. Use one of: ${Object.values(BUCKET_LABELS).join(", ")}.`);
      return;
    }
    let sectionId: string | null = null;
    if (cell(cols.section)) {
      const size = inchesFromText(cell(cols.section));
      const section = size === null ? undefined : sections.find((s) => Math.abs(s.sizeIn - size) < 0.01);
      if (!section) {
        errors.push(`Row ${n}: no ${cell(cols.section)} hole section on this well.`);
        return;
      }
      sectionId = section.id;
    }
    const money = moneyFromText(cell(cols.amount));
    if (!money) {
      errors.push(`Row ${n}: "${cell(cols.amount)}" isn't an amount.`);
      return;
    }
    const stated = cell(cols.currency).toUpperCase();
    if (stated && !(CURRENCIES as readonly string[]).includes(stated)) {
      errors.push(`Row ${n}: currency must be NGN or USD, not ${cell(cols.currency)}.`);
      return;
    }
    lines.push({ bucket, sectionId, budgetAmount: money.amount, currency: (stated as Currency) || money.currency || "NGN" });
  });
  return { lines, errors };
}

/** What would stop the AFE saving: duplicates, and USD lines with no exchange rate. */
export function checkAfe(lines: AfeLine[], fxRateUsdNgn: number | null, sections: HoleSection[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  const sectionLabel = (id: string | null) => {
    const s = id ? sections.find((x) => x.id === id) : undefined;
    return s ? ` (${s.sizeIn} in)` : "";
  };
  for (const l of lines) {
    const key = `${l.bucket}|${l.sectionId ?? ""}|${l.currency}`;
    if (seen.has(key)) errors.push(`${BUCKET_LABELS[l.bucket]}${sectionLabel(l.sectionId)} in ${l.currency} appears twice; combine them.`);
    seen.add(key);
    if (!(l.budgetAmount >= 0) || !Number.isFinite(l.budgetAmount)) errors.push(`${BUCKET_LABELS[l.bucket]}: the amount must be 0 or more.`);
  }
  if (lines.some((l) => l.currency === "USD") && !(fxRateUsdNgn && fxRateUsdNgn > 0)) {
    errors.push("Some lines are in USD: enter the exchange rate (naira per dollar).");
  }
  return errors;
}

/** An amount in naira, converting USD at the well's rate. */
export function toNaira(amount: number, currency: Currency, fxRateUsdNgn: number | null): number {
  return currency === "NGN" ? amount : amount * (fxRateUsdNgn ?? Number.NaN);
}

export interface AfeSummary {
  totalNgn: number;
  byBucket: { bucket: CostBucket; ngn: number }[];
}

/** The AFE in naira, in total and by bucket (sections summed). */
export function afeSummary(lines: AfeLine[], fxRateUsdNgn: number | null): AfeSummary {
  const byBucket = new Map<CostBucket, number>();
  for (const l of lines) byBucket.set(l.bucket, (byBucket.get(l.bucket) ?? 0) + toNaira(l.budgetAmount, l.currency, fxRateUsdNgn));
  const rows = COST_BUCKETS.filter((b) => byBucket.has(b)).map((bucket) => ({ bucket, ngn: byBucket.get(bucket)! }));
  return { totalNgn: rows.reduce((s, r) => s + r.ngn, 0), byBucket: rows };
}
