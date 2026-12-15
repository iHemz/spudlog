/**
 * Vendors' contracts on a well: the rates a cost line can charge. Pure.
 */
import type { CostBucket, Currency } from "./afe";

export interface Vendor {
  id: string;
  name: string;
  serviceType: string;
}

export interface Contract {
  id: string;
  vendorId: string;
  wellId: string;
  bucket: CostBucket;
  description: string;
  dayRate: number | null;
  standbyRate: number | null;
  /** Named unit rates, e.g. {"per joint run": 150}. */
  unitRates: Record<string, number>;
  contractValue: number | null;
  currency: Currency;
  startDate: string | null;
  endDate: string | null;
}

export type ContractInput = Omit<Contract, "id" | "wellId">;

/** What a cost line can charge under a contract: 'day', 'standby' or a unit rate's name. */
export interface RateItem {
  item: string;
  label: string;
  rate: number;
}

export function rateItems(c: Pick<Contract, "dayRate" | "standbyRate" | "unitRates">): RateItem[] {
  const items: RateItem[] = [];
  if (c.dayRate !== null) items.push({ item: "day", label: "Day rate", rate: c.dayRate });
  if (c.standbyRate !== null) items.push({ item: "standby", label: "Standby rate", rate: c.standbyRate });
  for (const [name, rate] of Object.entries(c.unitRates)) items.push({ item: name, label: name, rate });
  return items;
}

export const contractRate = (c: Contract, item: string | null): number | null =>
  item === null ? null : (rateItems(c).find((r) => r.item === item)?.rate ?? null);

/** True if the contract covers that date (open-ended at either end). */
export const contractCovers = (c: Pick<Contract, "startDate" | "endDate">, date: string) =>
  (!c.startDate || c.startDate <= date) && (!c.endDate || date <= c.endDate);

const RESERVED = ["day", "standby"];

export function checkContract(c: ContractInput): string[] {
  const errors: string[] = [];
  if (!c.vendorId) errors.push("Choose the vendor.");
  const rates = [c.dayRate, c.standbyRate, ...Object.values(c.unitRates)];
  if (rates.every((r) => r === null) && c.contractValue === null) {
    errors.push("Enter at least one rate, or the contract value.");
  }
  if ([...rates, c.contractValue].some((r) => r !== null && !(Number.isFinite(r) && r >= 0))) {
    errors.push("Rates and the contract value must be 0 or more.");
  }
  for (const name of Object.keys(c.unitRates)) {
    if (!name.trim()) errors.push("Every unit rate needs a name, e.g. \"per joint run\".");
    else if (RESERVED.includes(name.trim().toLowerCase())) errors.push(`Call the "${name}" unit rate something else: day and standby rates have their own fields.`);
  }
  if (c.startDate && c.endDate && c.endDate < c.startDate) errors.push("The end date is before the start date.");
  return errors;
}
