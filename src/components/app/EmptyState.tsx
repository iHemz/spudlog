import Link from "next/link";
import type { ReactNode } from "react";

/** One stroke picture per kind of empty list, drawn in the theme's accent. */
const ICONS = {
  well: (
    <>
      <path d="M12 3v14" />
      <path d="M8 21h8M9 17h6l-1 4h-4z" />
      <path d="M6 7h12M7.5 11h9" />
    </>
  ),
  report: (
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M9 12h7M9 16h7M9 8h3" />
    </>
  ),
  cost: <path d="M4 19V9M10 19V5M16 19v-7M22 19H2" />,
  contract: (
    <>
      <path d="M7 3h10v18H7z" />
      <path d="M10 8h4M10 12h4M10 16h2" />
    </>
  ),
  pipe: (
    <>
      <rect x="3" y="4" width="18" height="4" rx="2" />
      <rect x="3" y="10" width="18" height="4" rx="2" />
      <rect x="3" y="16" width="18" height="4" rx="2" />
    </>
  ),
  move: <path d="M4 8h13l-3-3M20 16H7l3 3" />,
  tally: (
    <>
      <path d="M5 4h14M5 9h14M5 14h14M5 19h9" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="M20 20l-4.5-4.5" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
} as const;

export type EmptyIcon = keyof typeof ICONS;
type Action = { href: string; label: string };

/**
 * What a list says before it has anything in it: a picture, what will appear
 * here, and the one thing that fills it. `compact` sits inside a card that
 * already has its own border and heading.
 */
export function EmptyState({
  icon,
  title,
  children,
  action,
  secondary,
  compact = false,
}: {
  icon: EmptyIcon;
  title: string;
  children?: ReactNode;
  action?: Action;
  secondary?: Action;
  compact?: boolean;
}) {
  return (
    <div
      className={
        compact
          ? "flex flex-col items-center px-4 py-8 text-center"
          : "flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center"
      }
    >
      <span
        aria-hidden="true"
        className={`flex items-center justify-center rounded-full ${
          icon === "check" ? "bg-emerald-50 text-emerald-700" : "bg-orange-50 text-orange-700"
        } ${compact ? "size-10" : "size-12"}`}
      >
        <svg
          viewBox="0 0 24 24"
          width={compact ? 20 : 24}
          height={compact ? 20 : 24}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {ICONS[icon]}
        </svg>
      </span>
      <p className={`mt-3 font-semibold text-slate-900 ${compact ? "text-sm" : "text-base"}`}>{title}</p>
      {children && <p className="mt-1 max-w-md text-sm text-slate-500">{children}</p>}
      {(action || secondary) && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {action && (
            <Link
              href={action.href}
              className="inline-flex min-h-11 items-center rounded-lg bg-orange-600 px-5 text-sm font-semibold text-white hover:bg-orange-700"
            >
              {action.label}
            </Link>
          )}
          {secondary && (
            <Link
              href={secondary.href}
              className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-orange-700 hover:underline"
            >
              {secondary.label}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
