import Link from "next/link";
import { formatDate } from "@/lib/format";
import { plural } from "@/lib/tubulars/stock";
import { summarise, type Tally } from "@/lib/tubulars/tally";
import { EmptyState } from "@/components/app/EmptyState";

const ft2 = (n: number) =>
  `${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ft`;

/** Tallies, one row each: string, pieces, length and whether it has been run. */
export function TallyList({
  tallies,
  wellNames,
}: {
  tallies: Tally[];
  wellNames?: Map<string, string>;
}) {
  if (!tallies.length)
    return (
      <EmptyState icon="tally" title="No tallies yet" compact>
        Each running tally appears here with its pieces, length and whether
        it has been run.
      </EmptyState>
    );
  return (
    <ul className="divide-y divide-slate-100">
      {tallies.map((t) => {
        const s = summarise(t);
        return (
          <li
            key={t.id}
            className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2 text-sm"
          >
            <div className="min-w-0">
              <Link
                href={`/wells/${t.wellId}/tally?id=${t.id}`}
                className="font-medium text-orange-700 underline"
              >
                {t.stringName}
              </Link>
              {wellNames && (
                <span className="text-slate-500">
                  {" "}
                  · {wellNames.get(t.wellId) ?? "Unknown well"}
                </span>
              )}
              <p className="text-slate-500">
                {plural(s.joints, "joint")}
                {s.pups > 0 && `, ${plural(s.pups, "pup")}`} · {ft2(s.totalFt)}
                {t.targetShoeFt !== null && ` · shoe at ${ft2(t.targetShoeFt)}`}
              </p>
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${t.status === "run" ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-700"}`}
            >
              {t.status === "run" ? `Run ${formatDate(t.runOn!)}` : "Draft"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
