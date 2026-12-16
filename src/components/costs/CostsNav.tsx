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
        <Link href={`/wells/${wellId}`} className="text-slate-500 hover:text-slate-900">
          {wellName}
        </Link>
        <span aria-hidden="true" className="px-1.5 text-slate-400">/</span>
        <span className="font-semibold text-slate-900">Costs</span>
      </p>
      <nav aria-label="Cost screens" className="mb-5 flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-slate-200/60 p-1 text-sm">
        {TABS.map((t) => (
          <Link
            key={t.href}
            href={`/wells/${wellId}/costs${t.href}`}
            aria-current={t.href === current ? "page" : undefined}
            className={`inline-flex min-h-9 items-center whitespace-nowrap rounded-md px-3 ${
              t.href === current ? "bg-white font-semibold text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
