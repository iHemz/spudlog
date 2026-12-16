import { formatDate } from "@/lib/format";
import type { Item } from "@/lib/tubulars/items";
import {
  checkTally,
  LINE_KIND_LABELS,
  summarise,
  type Tally,
} from "@/lib/tubulars/tally";

const ft2 = (n: number | null) =>
  n === null
    ? "–"
    : n.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

/** The running tally as a sheet for the rig floor: printed, or read on the public demo. */
export function TallySheet({
  tally,
  items,
  wellName,
  companyName,
}: {
  tally: Tally;
  items: Item[];
  wellName: string;
  companyName?: string;
}) {
  const s = summarise(tally);
  const { warnings } = checkTally(tally, { items });
  const item = new Map(items.map((i) => [i.id, i.standardName]));
  const facts: [string, string][] = [
    ["Well", wellName],
    [
      "Status",
      tally.status === "run" && tally.runOn
        ? `Run on ${formatDate(tally.runOn)}`
        : "Draft",
    ],
    ["Target shoe", `${ft2(tally.targetShoeFt)} ft`],
    ["Hanger", `${ft2(tally.targetHangerFt)} ft`],
    ["Total length", `${ft2(s.totalFt)} ft`],
    ["Pieces", `${s.joints} joints${s.pups ? `, ${s.pups} pups` : ""}`],
    ["Float collar", `${ft2(s.collarFt)} ft`],
    [
      s.leftToRunFt !== null && s.leftToRunFt < 0
        ? "Too long by"
        : "Left to run",
      `${ft2(s.leftToRunFt === null ? null : Math.abs(s.leftToRunFt))} ft`,
    ],
  ];
  return (
    <article aria-label="Tally sheet" className="text-sm">
      <header className="mb-3">
        {companyName && <p className="text-slate-500">{companyName}</p>}
        <h2 className="text-xl font-semibold">
          Running tally: {tally.stringName}
        </h2>
      </header>
      <dl className="mb-4 grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-4 print:grid-cols-4">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt className="text-slate-500">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      {warnings.length > 0 && (
        <ul className="mb-4 space-y-0.5 text-amber-800">
          {warnings.map((w) => (
            <li key={w}>⚠ {w}</li>
          ))}
        </ul>
      )}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse tabular-nums">
          <thead>
            <tr className="border-b border-slate-300 text-left">
              <th className="px-2 py-1 font-medium">#</th>
              <th className="px-2 py-1 font-medium">Kind</th>
              <th className="px-2 py-1 font-medium">Joint</th>
              <th className="px-2 py-1 font-medium">Item</th>
              <th className="px-2 py-1 text-right font-medium">Length</th>
              <th className="px-2 py-1 text-right font-medium">Cum.</th>
              <th className="px-2 py-1 text-right font-medium">Top</th>
              <th className="px-2 py-1 text-right font-medium">Bottom</th>
            </tr>
          </thead>
          <tbody>
            {s.rows.map((r) => (
              <tr
                key={r.line.id}
                className="break-inside-avoid border-b border-slate-100"
              >
                <td className="px-2 py-0.5 text-slate-500">{r.position}</td>
                <td className="px-2 py-0.5">{LINE_KIND_LABELS[r.line.kind]}</td>
                <td className="px-2 py-0.5">{r.line.jointNo}</td>
                <td className="px-2 py-0.5">
                  {r.line.itemId ? (
                    item.get(r.line.itemId)
                  ) : (
                    <span className="text-amber-800">No item</span>
                  )}
                </td>
                <td className="px-2 py-0.5 text-right">
                  {ft2(r.line.lengthFt)}
                </td>
                <td className="px-2 py-0.5 text-right">
                  {ft2(r.cumulativeFt)}
                </td>
                <td className="px-2 py-0.5 text-right">{ft2(r.topFt)}</td>
                <td className="px-2 py-0.5 text-right">{ft2(r.bottomFt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Feet, from RKB with the shoe at its target. Position 1 runs first.
      </p>
      <div className="mt-8 hidden grid-cols-2 gap-8 print:grid">
        <p className="border-t border-slate-400 pt-1">Tallied by</p>
        <p className="border-t border-slate-400 pt-1">Checked by</p>
      </div>
    </article>
  );
}
