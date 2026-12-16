import Link from "next/link";

/** Company-wide pipe screens. */
const TABS = [
  { href: "", label: "Stock" },
  { href: "/movements", label: "Movements" },
  { href: "/tallies", label: "Tallies" },
  { href: "/needs", label: "Needs" },
  { href: "/import", label: "Import stock" },
  { href: "/catalogue", label: "Catalogue" },
] as const;

export function TubularsNav({
  current,
}: {
  current: (typeof TABS)[number]["href"];
}) {
  return (
    <nav
      aria-label="Tubulars screens"
      className="mb-5 flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-slate-200/60 p-1 text-sm"
    >
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={`/tubulars${t.href}`}
          aria-current={t.href === current ? "page" : undefined}
          className={`inline-flex min-h-9 items-center whitespace-nowrap rounded-md px-3 ${t.href === current ? "bg-white font-semibold text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
