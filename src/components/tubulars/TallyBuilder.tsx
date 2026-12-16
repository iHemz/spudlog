"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { deleteTally, reopenTally, runTally } from "@/app/tubulars/actions";
import {
  inputClass,
  numberOrNull,
  primaryButton,
  secondaryButton,
} from "@/components/costs/styles";
import { isTally, type OutboxEntry } from "@/lib/offline/outbox";
import {
  listOutbox,
  putInOutbox,
  removeFromOutbox,
  syncOutbox,
} from "@/lib/offline/outboxStore";
import { formatDate } from "@/lib/format";
import type { Item } from "@/lib/tubulars/items";
import {
  applySpaceOut,
  DEFAULT_TOLERANCE_FT,
  planSpaceOut,
  type SpaceOutPlan,
} from "@/lib/tubulars/spaceOut";
import { plural, type StockLevel } from "@/lib/tubulars/stock";
import {
  checkTally,
  LINE_KIND_LABELS,
  LINE_KINDS,
  moveLine,
  nextJointNo,
  runBlockers,
  runUsage,
  suggestItem,
  suits,
  summarise,
  type LineKind,
  type Tally,
  type TallyInput,
  type TallyLineInput,
} from "@/lib/tubulars/tally";
import { TableSkeleton } from "@/components/app/Skeletons";
import { EmptyState } from "@/components/app/EmptyState";

const today = () => new Date().toLocaleDateString("en-CA");
const newId = () => crypto.randomUUID();
const ft2 = (n: number) =>
  `${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ft`;
const AUTOSAVE_MS = 800;
/** Reorder and remove: 40 px square on a phone, for gloved hands; compact from sm up. */
const LINE_BUTTON =
  "flex min-h-10 min-w-10 items-center justify-center rounded border border-slate-300 sm:min-h-0 sm:min-w-0 sm:px-2 sm:py-1";

type Row = Omit<TallyLineInput, "lengthFt"> & { length: string };
type Head = {
  stringName: string;
  sectionId: string;
  shoe: string;
  hanger: string;
  rkb: string;
};
type Section = {
  id: string;
  label: string;
  endFt: number;
  casingIn: number | null;
  casingLabel: string | null;
};

const text = (n: number | null) => (n === null ? "" : String(n));
const rowsOf = (t: TallyInput): Row[] =>
  t.lines.map(({ lengthFt, ...l }) => ({ ...l, length: text(lengthFt) }));
const headOf = (t: TallyInput | null): Head => ({
  stringName: t?.stringName ?? "",
  sectionId: t?.sectionId ?? "",
  shoe: text(t?.targetShoeFt ?? null),
  hanger: text(t?.targetHangerFt ?? 0),
  rkb: text(t?.rkbElevationFt ?? null),
});
const num = (s: string) => {
  const n = numberOrNull(s);
  return n === null ? null : n;
};

const toLines = (rows: Row[]): TallyLineInput[] =>
  rows.map(({ length, ...l }) => ({
    ...l,
    lengthFt: num(length) ?? Number.NaN,
  }));

/** The add bar after a line of kind `after`: what the next line most likely is. */
type AddBar = {
  kind: LineKind;
  itemId: string;
  jointNo: string;
  length: string;
};
function nextAdd(
  lines: TallyLineInput[],
  items: Item[],
  after?: LineKind,
): AddBar {
  const kind: LineKind =
    lines.length === 0
      ? "shoe"
      : !after || after === "shoe" || after === "collar"
        ? "joint"
        : after;
  return {
    kind,
    itemId: suggestItem(kind, lines, items) ?? "",
    jointNo: kind === "joint" ? nextJointNo(lines) : "",
    length: "",
  };
}

/** A plan's pups grouped by where they come from: "From Demo-7: 10 ft pup". */
function pupGroups(plan: SpaceOutPlan, wellName: string) {
  const groups = [
    { where: `From ${wellName}`, pups: plan.add.filter((p) => p.atWell) },
    { where: "To order", pups: plan.add.filter((p) => !p.atWell && p.itemId) },
    {
      where: "To order (not in the catalogue)",
      pups: plan.add.filter((p) => !p.atWell && !p.itemId),
    },
  ];
  return groups
    .filter((g) => g.pups.length)
    .map((g) => {
      const lengths = g.pups.map((p) => `${p.lengthFt} ft`);
      const list =
        lengths.length > 1
          ? `${lengths.slice(0, -1).join(", ")} and ${lengths.at(-1)}`
          : lengths[0];
      return {
        where: g.where,
        what: `${list} ${g.pups.length > 1 ? "pups" : "pup"}`,
      };
    });
}

/**
 * The running tally for one string: measure each joint on the rack, in the
 * order it goes in the hole, and watch the depths build up from the shoe.
 * Every change is kept on the device (it works with no signal) and sent
 * when there is a connection, like the daily report.
 */
export function TallyBuilder(props: {
  userId: string;
  well: { id: string; name: string };
  sections: Section[];
  items: Item[];
  /** Stock at this well, to warn when the tally uses more than is there. */
  wellStock: StockLevel[];
  /** The saved tally the page was opened for; null for a new one. */
  initial: Tally | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [id, setId] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [head, setHead] = useState<Head>(() => headOf(props.initial));
  const [rows, setRows] = useState<Row[]>(() =>
    props.initial ? rowsOf(props.initial) : [],
  );
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const [runOn, setRunOn] = useState(today);
  const [tolerance, setTolerance] = useState(String(DEFAULT_TOLERANCE_FT));
  const [add, setAdd] = useState(() => nextAdd([], props.items));
  const lengthRef = useRef<HTMLInputElement>(null);

  // Which tally this is: the one in the address, else a new one made here.
  // Offline, the cached page may hold another tally: the device copy wins.
  useEffect(() => {
    const urlId = new URLSearchParams(window.location.search).get("id");
    const tallyId = urlId ?? newId();
    if (!urlId)
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}?id=${tallyId}`,
      );
    const fromServer =
      props.initial && props.initial.id === tallyId ? props.initial : null;
    listOutbox()
      .catch((): OutboxEntry[] => [])
      .then((all) => {
        const copy = all
          .filter(isTally)
          .find((e) => e.id === tallyId && e.userId === props.userId);
        if (
          copy &&
          (!fromServer || copy.clientUpdatedAt > fromServer.clientUpdatedAt)
        ) {
          setHead(headOf(copy.tally));
          setRows(rowsOf(copy.tally));
          setAdd(nextAdd(copy.tally.lines, props.items));
          setServerErrors(copy.errors);
          setNotice({
            ok: true,
            text: "Showing the edits saved on this device; they haven't reached the server yet.",
          });
        } else if (fromServer) {
          setHead(headOf(fromServer));
          setRows(rowsOf(fromServer));
          setAdd(nextAdd(fromServer.lines, props.items));
        } else if (urlId) {
          setMissing(true);
        } else {
          setHead(headOf(null));
          setRows([]);
        }
        setId(tallyId);
      });
    // Only on first load: later refreshes keep the lines being edited.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isRun = Boolean(
    props.initial && props.initial.id === id && props.initial.status === "run",
  );
  const editable = props.canEdit && !isRun;

  const input: TallyInput = {
    id: id ?? "",
    sectionId: head.sectionId || null,
    stringName: head.stringName,
    targetShoeFt: num(head.shoe),
    targetHangerFt: num(head.hanger),
    rkbElevationFt: num(head.rkb),
    lines: toLines(rows),
  };
  const headErrors = [
    ...(["shoe", "hanger", "rkb"] as const).flatMap((k) =>
      Number.isNaN(num(head[k]))
        ? [
            `Enter the ${k === "rkb" ? "RKB elevation" : `${k} depth`} as a number.`,
          ]
        : [],
    ),
  ];
  const check = checkTally(input, {
    items: props.items,
    wellStock: props.wellStock,
    wellName: props.well.name,
  });
  const errors = [...headErrors, ...check.errors];
  const summary = summarise(input);
  const itemName = new Map(props.items.map((i) => [i.id, i.standardName]));

  // Keep every valid change on the device, so a closed tab or a flat battery loses nothing.
  const entry = () => ({
    kind: "tally" as const,
    id: id!,
    userId: props.userId,
    wellId: props.well.id,
    wellName: props.well.name,
    clientUpdatedAt: new Date().toISOString(),
    tally: input,
    state: "pending" as const,
    errors: [],
  });
  useEffect(() => {
    if (!dirty || !editable || !id || errors.length) return;
    const timer = window.setTimeout(() => {
      putInOutbox(entry())
        .then(() =>
          setSavedAt(
            new Date().toLocaleTimeString("en-GB", {
              hour: "2-digit",
              minute: "2-digit",
            }),
          ),
        )
        .catch(() =>
          setNotice({
            ok: false,
            text: "This browser can't keep the tally on the device (private mode?).",
          }),
        );
    }, AUTOSAVE_MS);
    return () => window.clearTimeout(timer);
    // entry() reads head and rows, which are the deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [head, rows, dirty, editable, id, errors.length]);

  const change = () => {
    setDirty(true);
    setNotice(null);
  };
  const setHeadField = (patch: Partial<Head>) => {
    change();
    setHead((h) => ({ ...h, ...patch }));
  };
  const setRow = (rowId: string, patch: Partial<Row>) => {
    change();
    setRows((rs) => rs.map((r) => (r.id === rowId ? { ...r, ...patch } : r)));
  };

  function chooseSection(sectionId: string) {
    const s = props.sections.find((x) => x.id === sectionId);
    setHeadField({
      sectionId,
      ...(s && !head.shoe ? { shoe: String(s.endFt) } : {}),
      ...(s?.casingLabel && !head.stringName.trim()
        ? { stringName: `${s.casingLabel} casing` }
        : {}),
    });
  }

  const lines = input.lines;

  const addLength = num(add.length);
  const addOk = addLength !== null && addLength > 0 && addLength < 100;
  function addLine() {
    if (!addOk) return;
    change();
    const next: Row[] = [
      ...rows,
      {
        id: newId(),
        itemId: add.itemId || null,
        jointNo: add.jointNo.trim(),
        kind: add.kind,
        note: "",
        length: add.length.trim(),
      },
    ];
    setRows(next);
    setAdd(nextAdd(toLines(next), props.items, add.kind));
    lengthRef.current?.focus();
  }
  function setAddKind(kind: LineKind) {
    setAdd((a) => ({
      ...a,
      kind,
      itemId: suggestItem(kind, lines, props.items) ?? "",
      jointNo: kind === "joint" ? nextJointNo(lines) : "",
    }));
  }

  /** Sends the tally now; true once the server holds this version. */
  async function send(): Promise<boolean> {
    if (errors.length) return false;
    try {
      await putInOutbox(entry());
    } catch {
      setNotice({
        ok: false,
        text: "This browser can't keep the tally on the device (private mode?). Nothing was saved.",
      });
      return false;
    }
    setDirty(false);
    const run = await syncOutbox(props.userId);
    if (run.kind === "offline") {
      setNotice({
        ok: true,
        text: "Saved on this device. It will be sent when you're back online.",
      });
      return false;
    }
    if (run.kind === "signed-out") {
      setNotice({
        ok: true,
        text: "Saved on this device. Sign in again and it will be sent.",
      });
      return false;
    }
    const result = run.results.get(id!);
    if (
      !result ||
      result.status === "conflict" ||
      result.status === "rejected"
    ) {
      setServerErrors(
        result?.status === "conflict"
          ? [
              "Someone saved a newer version of this tally, so this edit was not applied. Reload to see theirs.",
            ]
          : (result?.errors ?? [
              "Kept on this device; it will be sent again shortly.",
            ]),
      );
      return false;
    }
    setServerErrors([]);
    setNotice({ ok: true, text: "Saved." });
    router.refresh();
    return true;
  }

  function save() {
    start(async () => void (await send()));
  }

  function markRun() {
    start(async () => {
      if (!(await send())) return;
      const r = await runTally({ id: id!, runOn });
      if (r.errors.length) setServerErrors(r.errors);
      else {
        setNotice({
          ok: true,
          text: `Marked as run on ${formatDate(runOn)}. The pipe is off ${props.well.name}'s stock.`,
        });
        router.refresh();
      }
    });
  }

  function reopen() {
    if (
      !window.confirm(
        "Reopen this tally? Its pipe goes back on the well's stock until it's marked as run again.",
      )
    )
      return;
    start(async () => {
      const r = await reopenTally(id!);
      if (r.errors.length) setServerErrors(r.errors);
      else router.refresh();
    });
  }

  function remove() {
    if (!window.confirm("Delete this tally? This can't be undone.")) return;
    start(async () => {
      if (props.initial?.id === id) {
        const r = await deleteTally(id!);
        if (r.errors.length) return setServerErrors(r.errors);
      }
      await removeFromOutbox(id!).catch(() => undefined);
      router.push(`/wells/${props.well.id}/tallies`);
    });
  }

  if (missing) {
    return (
      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
        This tally isn&apos;t saved on this device, and the server copy
        can&apos;t be reached. Open it again when you have signal.
      </p>
    );
  }
  if (id === null)
    return <TableSkeleton label="Loading the tally…" rows={8} cols={5} />;

  const toleranceFt = num(tolerance);
  const spaceOut = planSpaceOut(input, {
    items: props.items,
    wellStock: props.wellStock,
    toleranceFt:
      toleranceFt !== null && toleranceFt >= 0
        ? toleranceFt
        : DEFAULT_TOLERANCE_FT,
  });
  function applyPlan(plan: SpaceOutPlan) {
    change();
    const byId = new Map(rows.map((r) => [r.id, r]));
    const next = applySpaceOut(input.lines, plan, newId).map(
      (l) => byId.get(l.id) ?? { ...l, length: String(l.lengthFt) },
    );
    setRows(next);
    setNotice({
      ok: true,
      text: `Spaced out${plan.add.length ? `: ${plural(plan.add.length, "pup")} added below the top joint` : ""}${plan.remove.length ? `, ${plan.remove.map((r) => r.label).join(" and ")} left out` : ""}. Measure the pups and enter their real lengths.`,
    });
  }
  const usage = runUsage(input);
  const blockers = runBlockers(input, { errors, warnings: check.warnings });
  const field = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    extra: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <label className="text-sm">
      <span className="text-slate-600">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={!editable}
        className={inputClass}
        {...extra}
      />
    </label>
  );

  return (
    <div className="space-y-4">
      <section
        aria-label="String"
        className="rounded-lg border border-slate-200 bg-white p-4"
      >
        {isRun && (
          <p className="mb-3 rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">
            Run on {formatDate(props.initial!.runOn!)}. Reopen it to change the
            lines.
          </p>
        )}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="col-span-2">
            {field(
              "String",
              head.stringName,
              (v) => setHeadField({ stringName: v }),
              { placeholder: '9-5/8" intermediate casing' },
            )}
          </div>
          <label className="col-span-2 text-sm">
            <span className="text-slate-600">Hole section</span>
            <select
              value={head.sectionId}
              onChange={(e) => chooseSection(e.target.value)}
              disabled={!editable}
              className={inputClass}
            >
              <option value="">None</option>
              {props.sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          {field(
            "Shoe depth (ft)",
            head.shoe,
            (v) => setHeadField({ shoe: v }),
            { inputMode: "decimal" },
          )}
          {field(
            "Hanger depth (ft)",
            head.hanger,
            (v) => setHeadField({ hanger: v }),
            { inputMode: "decimal" },
          )}
          {field(
            "RKB elevation (ft)",
            head.rkb,
            (v) => setHeadField({ rkb: v }),
            { inputMode: "decimal" },
          )}
        </div>
      </section>

      <section
        aria-label="Tally summary"
        className="sticky top-0 z-10 rounded-lg border border-slate-200 bg-white/95 p-3 text-sm shadow-sm backdrop-blur"
      >
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
          <div>
            <dt className="text-slate-500">Length</dt>
            <dd className="font-semibold">{ft2(summary.totalFt)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Pieces</dt>
            <dd className="font-semibold">
              {plural(summary.joints, "joint")}
              {summary.pups > 0 && `, ${plural(summary.pups, "pup")}`}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Float collar at</dt>
            <dd className="font-semibold">
              {summary.collarFt === null ? "–" : ft2(summary.collarFt)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">
              {summary.leftToRunFt !== null && summary.leftToRunFt < 0
                ? "Too long by"
                : "Left to run"}
            </dt>
            <dd
              className={`font-semibold ${summary.leftToRunFt !== null && summary.leftToRunFt < 0 ? "text-red-700" : ""}`}
            >
              {summary.leftToRunFt === null
                ? "Set shoe and hanger"
                : ft2(Math.abs(summary.leftToRunFt))}
            </dd>
          </div>
        </dl>
        <p className="mt-1 text-xs text-slate-500" aria-live="polite">
          {editable &&
            (errors.length
              ? "Not kept on the device until the errors below are fixed."
              : savedAt
                ? `Kept on this device at ${savedAt}.`
                : "")}
        </p>
      </section>

      {(errors.length > 0 ||
        check.warnings.length > 0 ||
        serverErrors.length > 0) && (
        <section
          aria-label="Tally checks"
          className="space-y-1 rounded-lg border border-slate-200 bg-white p-3 text-sm"
        >
          {[...serverErrors, ...errors].map((e) => (
            <p key={e} className="text-red-700">
              {e}
            </p>
          ))}
          {check.warnings.map((w) => (
            <p key={w} className="text-amber-800">
              ⚠ {w}
            </p>
          ))}
        </section>
      )}

      <section
        aria-label="Tally lines"
        className="rounded-lg border border-slate-200 bg-white"
      >
        <h2 className="border-b border-slate-200 px-4 py-2 font-semibold">
          Running order{" "}
          <span className="text-sm font-normal text-slate-500">
            · first in the hole at the top
          </span>
        </h2>
        {rows.length === 0 ? (
          <EmptyState icon="tally" title="No lines yet" compact>
            Start with the float shoe, then the shoe track joints and the float
            collar.
          </EmptyState>
        ) : (
          <ol className="divide-y divide-slate-100">
            {summary.rows.map((r, i) => {
              const row = rows[i];
              const joint = row.kind === "joint" || row.kind === "pup";
              return (
                <li
                  key={row.id}
                  className="grid grid-cols-[1.75rem_1fr_auto] sm:grid-cols-[2.5rem_1fr_auto] items-start gap-x-2 gap-y-1 px-3 py-2 text-sm"
                  aria-label={`Line ${r.position}`}
                >
                  <span className="pt-1.5 text-slate-500">{r.position}</span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={row.kind}
                        onChange={(e) =>
                          setRow(row.id, { kind: e.target.value as LineKind })
                        }
                        disabled={!editable}
                        aria-label={`Kind, line ${r.position}`}
                        className="rounded border border-slate-300 bg-white px-1 py-1 text-base sm:text-sm"
                      >
                        {LINE_KINDS.map((k) => (
                          <option key={k} value={k}>
                            {LINE_KIND_LABELS[k]}
                          </option>
                        ))}
                      </select>
                      {joint && (
                        <input
                          value={row.jointNo}
                          onChange={(e) =>
                            setRow(row.id, { jointNo: e.target.value })
                          }
                          disabled={!editable}
                          aria-label={`Joint number, line ${r.position}`}
                          placeholder="No."
                          className="w-14 rounded border border-slate-300 px-2 py-1 text-base sm:w-16 sm:text-sm"
                        />
                      )}
                      <input
                        value={row.length}
                        onChange={(e) =>
                          setRow(row.id, { length: e.target.value })
                        }
                        disabled={!editable}
                        inputMode="decimal"
                        aria-label={`Length, line ${r.position}`}
                        className="w-20 rounded border border-slate-300 px-2 py-1 text-right text-base sm:w-24 sm:text-sm"
                      />
                      <span className="text-slate-500">ft</span>
                    </div>
                    <select
                      value={row.itemId ?? ""}
                      onChange={(e) =>
                        setRow(row.id, { itemId: e.target.value || null })
                      }
                      disabled={!editable}
                      aria-label={`Item, line ${r.position}`}
                      className="block w-full truncate rounded border border-slate-300 bg-white px-1 py-1 text-base sm:text-sm"
                    >
                      <option value="">
                        {itemName.size
                          ? "No item"
                          : "Add items to the catalogue"}
                      </option>
                      {props.items
                        .filter(
                          (it) => suits(row.kind, it) || it.id === row.itemId,
                        )
                        .map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.standardName}
                          </option>
                        ))}
                    </select>
                    <p className="text-xs text-slate-500">
                      Cum. {ft2(r.cumulativeFt)}
                      {r.topFt !== null &&
                        r.bottomFt !== null &&
                        ` · ${ft2(r.topFt)} to ${ft2(r.bottomFt)}`}
                    </p>
                  </div>
                  {editable && (
                    <div className="flex gap-1">
                      <button
                        type="button"
                        className={LINE_BUTTON}
                        aria-label={`Move line ${r.position} up`}
                        onClick={() => (
                          change(),
                          setRows((rs) => moveLine(rs, i, -1))
                        )}
                        disabled={i === 0}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className={LINE_BUTTON}
                        aria-label={`Move line ${r.position} down`}
                        onClick={() => (
                          change(),
                          setRows((rs) => moveLine(rs, i, 1))
                        )}
                        disabled={i === rows.length - 1}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className={`${LINE_BUTTON} text-red-700`}
                        aria-label={`Remove line ${r.position}`}
                        onClick={() => (
                          change(),
                          setRows((rs) => rs.filter((x) => x.id !== row.id))
                        )}
                      >
                        ✕
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}

        {editable && (
          <form
            aria-label="Add a line"
            className="grid grid-cols-2 items-end gap-2 border-t border-slate-200 bg-slate-50 p-3 sm:grid-cols-[auto_1fr_5rem_7rem_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              addLine();
            }}
          >
            <label className="text-sm">
              <span className="text-slate-600">Next</span>
              <select
                value={add.kind}
                onChange={(e) => setAddKind(e.target.value as LineKind)}
                className={inputClass}
              >
                {LINE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {LINE_KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Item</span>
              <select
                value={add.itemId}
                onChange={(e) => setAdd({ ...add, itemId: e.target.value })}
                className={`${inputClass} truncate`}
              >
                <option value="">No item</option>
                {props.items
                  .filter((it) => suits(add.kind, it))
                  .map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.standardName}
                    </option>
                  ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Joint no.</span>
              <input
                value={add.jointNo}
                onChange={(e) => setAdd({ ...add, jointNo: e.target.value })}
                className={inputClass}
              />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Length (ft)</span>
              <input
                ref={lengthRef}
                value={add.length}
                onChange={(e) => setAdd({ ...add, length: e.target.value })}
                inputMode="decimal"
                className={inputClass}
              />
            </label>
            <button
              type="submit"
              className={`${primaryButton} col-span-2 sm:col-span-1`}
              disabled={!addOk}
            >
              Add
            </button>
          </form>
        )}
      </section>

      <section
        aria-label="Space-out"
        className="space-y-2 rounded-lg border border-slate-200 bg-white p-4 text-sm"
      >
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="font-semibold">Space-out</h2>
          <label className="flex items-center gap-2">
            <span className="text-slate-600">Shoe may land up to</span>
            <input
              value={tolerance}
              onChange={(e) => setTolerance(e.target.value)}
              inputMode="decimal"
              aria-label="Space-out tolerance (ft)"
              className="w-16 rounded border border-slate-300 px-2 py-1 text-right text-base sm:text-sm"
            />
            <span className="text-slate-600">ft above target</span>
          </label>
        </div>
        {spaceOut.leftFt === null ? (
          <p className="text-slate-500">
            Set the shoe and hanger depths to space out the string.
          </p>
        ) : spaceOut.spacedOut ? (
          <p className="rounded-md bg-green-50 px-3 py-2 text-green-800">
            Spaced out: the shoe lands {ft2(spaceOut.leftFt)} above its target,
            at {ft2(input.targetShoeFt! - spaceOut.leftFt)}.
          </p>
        ) : (
          <>
            <p>
              The string is {ft2(Math.abs(spaceOut.leftFt))}{" "}
              {spaceOut.leftFt > 0
                ? "short of the hanger"
                : "too long for the hanger"}
              .{spaceOut.plans.length > 0 && " Ways to land it:"}
            </p>
            {spaceOut.plans.length === 0 ? (
              <p className="text-amber-800">
                No set of pups closes the gap
                {spaceOut.leftFt > 0
                  ? `: the shoe lands ${ft2(spaceOut.leftFt)} above its target as it is.`
                  : "."}
              </p>
            ) : (
              <ol className="space-y-2">
                {spaceOut.plans.map((plan, i) => (
                  <li
                    key={i}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-md border border-slate-100 p-2"
                    aria-label={`Space-out option ${i + 1}`}
                  >
                    <div className="min-w-0">
                      {pupGroups(plan, props.well.name).map((g) => (
                        <p key={g.where}>
                          <span className="text-slate-500">{g.where}:</span>{" "}
                          {g.what}
                        </p>
                      ))}
                      {plan.remove.length > 0 && (
                        <p>
                          Leave out{" "}
                          {plan.remove
                            .map((r) => `${r.label} (${ft2(r.lengthFt)})`)
                            .join(" and ")}
                        </p>
                      )}
                      <p
                        className={
                          plan.withinTolerance
                            ? "text-slate-500"
                            : "text-amber-800"
                        }
                      >
                        Shoe at {ft2(plan.shoeFt)}, {ft2(plan.leftFt)} above
                        target
                        {!plan.withinTolerance && ": outside the tolerance"}.
                      </p>
                    </div>
                    {editable && (
                      <button
                        type="button"
                        className={secondaryButton}
                        onClick={() => applyPlan(plan)}
                      >
                        Apply
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            )}
            {!spaceOut.mainItemId && (
              <p className="text-slate-500">
                Choose the joints&apos; item to be offered matching pups from
                stock.
              </p>
            )}
          </>
        )}
      </section>

      {props.canEdit && (
        <section
          aria-label="Save and run"
          className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 text-sm"
        >
          {!isRun ? (
            <>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={primaryButton}
                  disabled={pending || errors.length > 0}
                  onClick={save}
                >
                  {pending ? "Saving…" : "Save tally"}
                </button>
                <button
                  type="button"
                  className={secondaryButton}
                  disabled={pending}
                  onClick={remove}
                >
                  Delete tally
                </button>
              </div>
              <div className="border-t border-slate-100 pt-3">
                <h2 className="font-semibold">Mark as run</h2>
                <p className="text-slate-500">
                  Once the string is in the hole: takes{" "}
                  {usage.length
                    ? usage
                        .map((u) => `${u.joints} × ${itemName.get(u.itemId)}`)
                        .join(", ")
                    : "its pieces"}{" "}
                  off {props.well.name}&apos;s stock.
                </p>
                {blockers.length > 0 && (
                  <p className="text-slate-600">
                    Before marking it as run: {blockers.join(" ")}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <label>
                    <span className="text-slate-600">Run on</span>
                    <input
                      type="date"
                      value={runOn}
                      onChange={(e) => setRunOn(e.target.value)}
                      className={inputClass}
                    />
                  </label>
                  <button
                    type="button"
                    className={secondaryButton}
                    disabled={pending || blockers.length > 0}
                    onClick={markRun}
                  >
                    Mark as run
                  </button>
                </div>
              </div>
            </>
          ) : (
            <button
              type="button"
              className={secondaryButton}
              disabled={pending}
              onClick={reopen}
            >
              Reopen tally
            </button>
          )}
        </section>
      )}

      {props.initial?.id === id && (
        <p className="flex flex-wrap gap-3 text-sm">
          <a
            href={`/wells/${props.well.id}/tally/print?id=${id}`}
            className="text-orange-700 underline"
          >
            Printable tally sheet
          </a>
          <a
            href={`/api/v1/wells/${props.well.id}/tallies/${id}/export`}
            className="text-orange-700 underline"
          >
            Excel
          </a>
          {dirty && <span className="text-slate-500">(as last saved)</span>}
        </p>
      )}

      {notice && (
        <p
          role="status"
          className={`rounded-md px-3 py-2 text-sm ${notice.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}
        >
          {notice.text}
        </p>
      )}
    </div>
  );
}
