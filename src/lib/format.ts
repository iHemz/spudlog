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
export const formatPercent = (share: number) => `${number.format(share * 100)}%`;

/** "2026-12-28" → "28 Dec 2026". Dates are plain calendar dates (UTC). */
export function formatDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
