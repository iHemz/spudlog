/**
 * Reads a vendor's statement (or any list of charges) pasted from Excel or
 * a CSV file, for one vendor and optionally one contract. Pure.
 *
 * Columns, by header (any order, case ignored): date, description, quantity,
 * rate, amount, ticket, item, bucket. Date and either amount or rate are
 * needed; quantity defaults to 1. With a contract, the bucket comes from it
 * and an item ("day", "standby", a unit rate) is matched to its rates.
 */
import { parseCsv, toIsoDate } from "../drilling/reportImport";
import { bucketFromText, moneyFromText, type CostBucket, type Currency } from "./afe";
import { contractCovers, rateItems, type Contract } from "./contracts";
import { lineAmount } from "./costLines";

export const STATEMENT_CSV_TEMPLATE = [
  "date,ticket,description,item,quantity,rate,amount",
  "2026-12-01,ATL-0412,Rig operating,day,1,18000,18000",
  "2026-12-02,ATL-0413,Rig on standby (top drive repair),standby,0.5,15000,7500",
  "2026-12-03,ATL-0414,Rig move,rig move,1,120000,",
].join("\n");

export interface StatementLine {
  row: number;
  costDate: string;
  ticketRef: string;
  description: string;
  rateItem: string | null;
  quantity: number;
  rate: number;
  amount: number;
  bucket: CostBucket;
  currency: Currency;
}

export interface ParsedStatement {
  lines: StatementLine[];
  errors: string[];
}

type Column = "date" | "ticket" | "description" | "item" | "quantity" | "rate" | "amount" | "bucket";
const ALIASES: Record<Column, string[]> = {
  date: ["date", "day", "service date", "work date"],
  ticket: ["ticket", "ticket no", "ticket number", "ticket ref", "ref", "reference", "invoice", "invoice no"],
  description: ["description", "details", "service", "narrative"],
  item: ["item", "rate item", "rate type", "charge", "charge type"],
  quantity: ["quantity", "qty", "days", "units", "hours"],
  rate: ["rate", "unit rate", "unit price", "price"],
  amount: ["amount", "total", "value", "line total", "charge amount"],
  bucket: ["bucket", "category", "cost bucket"],
};
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function parseStatementCsv(
  text: string,
  opts: { contract: Contract | null; bucket: CostBucket | null; currency: Currency },
): ParsedStatement {
  const rows = parseCsv(text).filter((r) => r.some((c) => c.trim() !== ""));
  if (rows.length < 2) return { lines: [], errors: ["Paste a header row and at least one charge."] };

  const header = rows[0].map(words);
  const col = (k: Column) => header.findIndex((h) => ALIASES[k].includes(h));
  const index = Object.fromEntries((Object.keys(ALIASES) as Column[]).map((k) => [k, col(k)])) as Record<Column, number>;
  if (index.date < 0 || (index.amount < 0 && index.rate < 0)) {
    return { lines: [], errors: ["The header needs a date column and an amount or rate column."] };
  }

  const { contract } = opts;
  const items = contract ? rateItems(contract) : [];
  const currency = contract?.currency ?? opts.currency;
  const lines: StatementLine[] = [];
  const errors: string[] = [];

  rows.slice(1).forEach((row, i) => {
    const n = i + 2;
    const cell = (k: Column) => (index[k] >= 0 ? (row[index[k]] ?? "").trim() : "");
    const fail = (why: string) => errors.push(`Row ${n}: ${why}`);

    const costDate = toIsoDate(cell("date"));
    if (!costDate) return fail(`"${cell("date")}" isn't a date (use 2026-12-14 or 14/12/2026).`);
    if (contract && !contractCovers(contract, costDate)) return fail(`the contract doesn't cover ${costDate}.`);

    const num = (k: Column) => {
      if (!cell(k)) return null;
      const m = moneyFromText(cell(k));
      return m ? m.amount : Number.NaN;
    };
    const qty = num("quantity");
    const rate = num("rate");
    const amount = num("amount");
    if ([qty, rate, amount].some((v) => Number.isNaN(v))) return fail("a quantity, rate or amount isn't a number.");

    let quantity = qty ?? 1;
    let unitRate = rate;
    if (unitRate === null) {
      if (amount === null) return fail("enter the rate or the amount.");
      // Only a total: one unit at that amount.
      quantity = qty ?? 1;
      unitRate = qty ? amount / qty : amount;
    }
    if (!(quantity > 0)) return fail("the quantity must be more than 0.");
    const total = lineAmount(quantity, unitRate);
    if (amount !== null && Math.abs(total - amount) > 0.01) {
      return fail(`the amount ${amount} isn't quantity × rate (${quantity} × ${unitRate} = ${total}).`);
    }

    // The rate item: named in the sheet, or the contract rate the charge matches.
    let rateItem: string | null = null;
    const named = cell("item");
    if (named) {
      const match = items.find((it) => words(it.item) === words(named) || words(it.label) === words(named));
      if (contract && !match) return fail(`the contract has no "${named}" rate.`);
      rateItem = match?.item ?? null;
    } else if (contract && rate !== null) {
      const matches = items.filter((it) => it.rate === unitRate);
      if (matches.length === 1) rateItem = matches[0].item;
    }

    const bucket = (cell("bucket") && bucketFromText(cell("bucket"))) || contract?.bucket || opts.bucket;
    if (!bucket) return fail(cell("bucket") ? `"${cell("bucket")}" isn't a cost bucket.` : "choose a cost bucket for these charges.");

    lines.push({
      row: n,
      costDate,
      ticketRef: cell("ticket"),
      description: cell("description"),
      rateItem,
      quantity,
      rate: unitRate,
      amount: total,
      bucket,
      currency,
    });
  });
  return { lines, errors };
}

/** Lines whose ticket is already recorded for this vendor; they're skipped on import. */
export function alreadyRecorded(lines: StatementLine[], existingTickets: string[]): Set<number> {
  const seen = new Set(existingTickets.map((t) => t.trim().toLowerCase()).filter(Boolean));
  return new Set(lines.filter((l) => l.ticketRef && seen.has(l.ticketRef.toLowerCase())).map((l) => l.row));
}
