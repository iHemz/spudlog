/** Shared form styles for the cost screens. */
export const inputClass =
  "block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-base focus:border-orange-600 focus:outline-none focus:ring-3 focus:ring-orange-200";
export const secondaryButton =
  "inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-50";
export const primaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-lg bg-orange-600 px-5 font-semibold text-white hover:bg-orange-700 disabled:opacity-60";

/** "" → null, "1,500" → 1500, "abc" → NaN. */
export const numberOrNull = (s: string) => (s.trim() === "" ? null : Number(s.replace(/[,\s₦$]/g, "")));
