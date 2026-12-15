/**
 * Cost lines: what was spent, on what, against which contract. Pure.
 */
import { BUCKET_LABELS, COST_BUCKETS, CURRENCIES, type CostBucket, type Currency } from "./afe";
import { contractCovers, contractRate, type Contract } from "./contracts";

export const COST_STATUSES = ["committed", "invoiced", "paid"] as const;
export type CostStatus = (typeof COST_STATUSES)[number];
export const STATUS_LABELS: Record<CostStatus, string> = { committed: "Committed", invoiced: "Invoiced", paid: "Paid" };

export const COST_SOURCES = ["manual", "ddr", "import"] as const;
export type CostSource = (typeof COST_SOURCES)[number];

export interface CostLineInput {
  costDate: string;
  vendorId: string | null;
  contractId: string | null;
  bucket: CostBucket;
  sectionId: string | null;
  description: string;
  /** 'day', 'standby', a unit rate's name, or null for a manual amount. */
  rateItem: string | null;
  quantity: number;
  rate: number;
  currency: Currency;
  status: CostStatus;
  ticketRef: string;
}

export interface CostLine extends CostLineInput {
  id: string;
  wellId: string;
  reportId: string | null;
  source: CostSource;
  /** quantity x rate, rounded to kobo or cents, as the database computes it. */
  amount: number;
}

/** Same rounding as the database's generated column. */
export const lineAmount = (quantity: number, rate: number) => Math.round(quantity * rate * 100) / 100;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * What would stop a cost line saving. A contract, when given, must belong
 * to the line's vendor, cover its date and have the rate item it charges.
 */
export function checkCostLine(line: CostLineInput, contract: Contract | null): string[] {
  const errors: string[] = [];
  if (!ISO_DATE.test(line.costDate) || Number.isNaN(Date.parse(line.costDate))) errors.push("Enter the date.");
  if (!(COST_BUCKETS as readonly string[]).includes(line.bucket)) errors.push("Choose a cost bucket.");
  if (!(CURRENCIES as readonly string[]).includes(line.currency)) errors.push("Currency must be NGN or USD.");
  if (!(Number.isFinite(line.quantity) && line.quantity > 0)) errors.push("The quantity must be more than 0.");
  if (!(Number.isFinite(line.rate) && line.rate >= 0)) errors.push("The rate must be 0 or more.");
  if (contract) {
    if (line.vendorId !== contract.vendorId) errors.push("That contract belongs to another vendor.");
    if (ISO_DATE.test(line.costDate) && !contractCovers(contract, line.costDate)) {
      errors.push(`The contract doesn't cover ${line.costDate}.`);
    }
    if (line.rateItem !== null && contractRate(contract, line.rateItem) === null) {
      errors.push(`The contract has no "${line.rateItem}" rate.`);
    }
    if (line.currency !== contract.currency) errors.push(`The contract is in ${contract.currency}.`);
  }
  return errors;
}

/** "Rig · day rate", "Mud", for lists. */
export const lineLabel = (l: Pick<CostLineInput, "bucket" | "rateItem">) =>
  l.rateItem ? `${BUCKET_LABELS[l.bucket]} · ${l.rateItem === "day" ? "day rate" : l.rateItem === "standby" ? "standby" : l.rateItem}` : BUCKET_LABELS[l.bucket];
