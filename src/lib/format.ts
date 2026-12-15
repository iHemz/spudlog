/** Display helpers. Units: depth in feet, time in hours. */

const FRACTIONS: Record<number, string> = {
  0.125: "1/8",
  0.25: "1/4",
  0.375: "3/8",
  0.5: "1/2",
  0.625: "5/8",
  0.75: "3/4",
  0.875: "7/8",
};

/** Hole and casing sizes the way the rig writes them: 12.25 → 12-1/4". */
export function formatInches(size: number): string {
  const whole = Math.floor(size);
  const fraction = FRACTIONS[Math.round((size - whole) * 1000) / 1000];
  return fraction ? `${whole}-${fraction}"` : `${size}"`;
}

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

export const formatFt = (ft: number) => `${number.format(ft)} ft`;
export const formatHours = (h: number) => `${number.format(h)} h`;
export const formatNumber = (n: number) => number.format(n);
/** Quantities such as 0.8333 days, to 4 decimals. */
export const formatQuantity = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 4 });
export const formatPercent = (share: number) => `${number.format(share * 100)}%`;

/**
 * Where a well stands against its plan, from days behind (negative: ahead).
 * Anything that rounds to 0.0 days is "on plan", never "-0 days ahead".
 */
export function planStatus(daysBehind: number): { text: string; behind: boolean } {
  const days = Math.round(Math.abs(daysBehind) * 10) / 10;
  if (days === 0 || !Number.isFinite(days)) return { text: "on plan", behind: false };
  const amount = `${number.format(days)} day${days === 1 ? "" : "s"}`;
  return daysBehind > 0 ? { text: `${amount} behind`, behind: true } : { text: `${amount} ahead`, behind: false };
}

/** "2026-12-28" → "28 Dec 2026". Dates are plain calendar dates (UTC). */
export function formatDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/** "₦1,250,000" or "$450,000"; whole units, as AFEs are written. */
export function formatMoney(amount: number, currency: "NGN" | "USD" = "NGN"): string {
  if (!Number.isFinite(amount)) return "—";
  return (currency === "USD" ? dollars : naira).format(amount);
}
