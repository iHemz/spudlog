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
      className="mb-4 flex gap-1 overflow-x-auto border-b border-slate-200 text-sm"
    >
      <span className="mr-3 self-center font-semibold text-slate-500">
        Tubulars
      </span>
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={`/tubulars${t.href}`}
          aria-current={t.href === current ? "page" : undefined}
          className={`whitespace-nowrap border-b-2 px-3 py-2 ${t.href === current ? "border-orange-600 font-medium text-orange-700" : "border-transparent text-slate-600 hover:text-slate-900"}`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
