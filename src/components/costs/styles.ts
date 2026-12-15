/** Shared form styles for the cost screens. */
export const inputClass =
  "block w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-base focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200";
export const secondaryButton =
  "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-50";
export const primaryButton =
  "rounded-md bg-orange-600 px-4 py-2 font-medium text-white hover:bg-orange-700 disabled:opacity-60";

/** "" → null, "1,500" → 1500, "abc" → NaN. */
export const numberOrNull = (s: string) => (s.trim() === "" ? null : Number(s.replace(/[,\s₦$]/g, "")));
