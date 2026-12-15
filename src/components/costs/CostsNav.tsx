import Link from "next/link";

const TABS = [
  { href: "", label: "Overview" },
  { href: "/lines", label: "Cost lines" },
  { href: "/cash", label: "Cash plan" },
  { href: "/contracts", label: "Contracts" },
  { href: "/fill", label: "Fill from DDRs" },
  { href: "/import", label: "Import statement" },
  { href: "/check", label: "Ticket check" },
] as const;

/** Tabs across the cost screens of one well. */
export function CostsNav({ wellId, wellName, current }: { wellId: string; wellName: string; current: (typeof TABS)[number]["href"] }) {
  return (
    <>
      <p className="mb-2 text-sm">
        <Link href={`/wells/${wellId}`} className="text-slate-500 underline">
          {wellName}
        </Link>
      </p>
      <nav aria-label="Cost screens" className="mb-4 flex gap-1 overflow-x-auto border-b border-slate-200 text-sm">
        {TABS.map((t) => (
          <Link
            key={t.href}
            href={`/wells/${wellId}/costs${t.href}`}
            aria-current={t.href === current ? "page" : undefined}
            className={
              t.href === current
                ? "-mb-px whitespace-nowrap border-b-2 border-orange-600 px-3 py-2 font-medium text-orange-700"
                : "whitespace-nowrap px-3 py-2 text-slate-600 hover:text-slate-900"
            }
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
