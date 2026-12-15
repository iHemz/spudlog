import { describe, expect, it } from "vitest";
import { demoItems } from "./demoItems";
import { demoTally } from "./demoTally";
import {
  checkTally,
  moveLine,
  nextJointNo,
  suggestItem,
  runBlockers,
  runUsage,
  summarise,
  type TallyInput,
  type TallyLineInput,
} from "./tally";

const items = demoItems();
const [, , casing, , tubing, pup, shoe, collar] = items.map((i) => i.id);
let n = 0;
const line = (over: Partial<TallyLineInput> = {}): TallyLineInput => ({
  id: `l${n++}`,
  itemId: casing,
  jointNo: "",
  lengthFt: 40,
  kind: "joint",
  note: "",
  ...over,
});
const tally = (
  lines: TallyLineInput[],
  over: Partial<TallyInput> = {},
): TallyInput => ({
  id: "t1",
  sectionId: null,
  stringName: '9-5/8" casing',
  targetShoeFt: 1000,
  targetHangerFt: 0,
  rkbElevationFt: null,
  lines,
  ...over,
});
const good = () => [
  line({ kind: "shoe", itemId: shoe, lengthFt: 1.5 }),
  line({ jointNo: "1", lengthFt: 40 }),
  line({ kind: "collar", itemId: collar, lengthFt: 1.5 }),
  line({ jointNo: "2", lengthFt: 41 }),
];

describe("summarise", () => {
  it("stacks the lines up from the shoe and gives each one's depth from RKB", () => {
    const s = summarise(tally(good()));
    expect(s.rows.map((r) => [r.cumulativeFt, r.bottomFt, r.topFt])).toEqual([
      [1.5, 1000, 998.5],
      [41.5, 998.5, 958.5],
      [43, 958.5, 957],
      [84, 957, 916],
    ]);
    expect(s).toMatchObject({
      totalFt: 84,
      joints: 2,
      pups: 0,
      collarFt: 957,
      topOfStringFt: 916,
      leftToRunFt: 916,
    });
  });

  it("gives lengths but no depths without a shoe depth", () => {
    const s = summarise(tally(good(), { targetShoeFt: null }));
    expect(s.rows[1]).toMatchObject({
      cumulativeFt: 41.5,
      bottomFt: null,
      topFt: null,
    });
    expect(s.leftToRunFt).toBeNull();
  });

  it("measures what is left to run to a hanger below the rotary", () => {
    expect(
      summarise(tally(good(), { targetShoeFt: 100, targetHangerFt: 20 }))
        .leftToRunFt,
    ).toBe(-4);
  });

  it("adds without floating-point drift", () => {
    const lines = Array.from({ length: 10 }, () => line({ lengthFt: 40.1 }));
    expect(summarise(tally(lines)).totalFt).toBe(401);
  });
});

describe("checkTally", () => {
  const check = (
    t: TallyInput,
    wellStock?: Parameters<typeof checkTally>[1]["wellStock"],
  ) => checkTally(t, { items, wellStock, wellName: "Demo-7" });

  it("passes a tidy string", () => {
    expect(check(tally(good()))).toEqual({ errors: [], warnings: [] });
  });

  it("blocks unmeasured lines, repeated joint numbers, an unknown item and a bad hanger", () => {
    const lines = [
      ...good(),
      line({ jointNo: "2", lengthFt: 0 }),
      line({ jointNo: "9", itemId: "gone", lengthFt: 120 }),
    ];
    expect(
      check(tally(lines, { stringName: " ", targetHangerFt: 1200 })).errors,
    ).toEqual([
      'Name the string, e.g. 9-5/8" production casing.',
      "The hanger must be shallower than the shoe.",
      "Measure joint 2, joint 9: a length between 0 and 100 ft.",
      "The item on joint 9 is no longer in the catalogue.",
      "Joint number 2 is in the tally twice.",
    ]);
  });

  it("warns on a missing or misplaced shoe and collar", () => {
    expect(check(tally([line({ jointNo: "1" })])).warnings).toEqual([
      "No float shoe: it runs first, at the bottom of the string.",
      "No float collar: the cement plug lands on it.",
    ]);
    const [s, j1, c, j2] = good();
    expect(check(tally([j1, s, c, j2])).warnings).toEqual([
      "The float shoe should be the first line: it goes in the hole first.",
    ]);
    const long = [
      s,
      ...["1", "2", "3", "4"].map((jointNo) => line({ jointNo })),
      c,
    ];
    expect(check(tally(long)).warnings).toEqual([
      "The float collar is 4 joints above the shoe; a shoe track is usually 1 to 3.",
    ]);
  });

  it("warns on joints with no item, the wrong item, or a length outside the range", () => {
    const lines = [
      ...good(),
      line({ jointNo: "3", itemId: null }),
      line({ jointNo: "4", itemId: shoe }),
      line({ jointNo: "5", lengthFt: 4.15 }),
    ];
    expect(check(tally(lines)).warnings).toEqual([
      "Choose the item for joint 3: without one it can't come off stock when the string is run.",
      "The item on joint 4 doesn't match its kind of line.",
      "Check the length of joint 5 (4.15 ft, R3 is 34 to 48).",
    ]);
    // A pup can be the pup item or the pipe itself; tubing as a casing joint is fine by kind.
    expect(
      check(
        tally([
          ...good(),
          line({ kind: "pup", itemId: pup, lengthFt: 10 }),
          line({ jointNo: "6", itemId: tubing, lengthFt: 30 }),
        ]),
      ).warnings,
    ).toEqual([]);
  });

  it("warns when the tally uses more than the well holds, and when the string is too long", () => {
    const stock = [
      {
        itemId: casing,
        locationId: "w",
        joints: 1,
        lengthFt: 40,
        lengthKnown: true,
      },
    ];
    const w = check(tally(good(), { targetShoeFt: 80 }), stock).warnings;
    expect(w).toContain(
      `The tally uses 2 of ${items[2].standardName}; Demo-7 holds 1. Record the transfer to the well first.`,
    );
    expect(w).toContain(
      "The string is 4.00 ft too long for the hanger depth: take a joint out or space out with pups.",
    );
  });
});

describe("running it", () => {
  it("takes one piece per line off stock, by item", () => {
    expect(runUsage(tally(good()))).toEqual([
      { itemId: shoe, joints: 1, lengthFt: 1.5 },
      { itemId: casing, joints: 2, lengthFt: 81 },
      { itemId: collar, joints: 1, lengthFt: 1.5 },
    ]);
  });

  it("can't be run with errors, no lines, or joints with no item", () => {
    const t = tally([...good(), line({ jointNo: "3", itemId: null })]);
    expect(runBlockers(t, checkTally(t, { items }))).toEqual([
      "Choose the item for joint 3 first.",
    ]);
    const empty = tally([]);
    expect(runBlockers(empty, checkTally(empty, { items }))).toEqual([
      "The tally has no lines.",
    ]);
  });
});

describe("editing helpers", () => {
  it("numbers the next joint after the highest so far", () => {
    expect(nextJointNo([])).toBe("1");
    expect(nextJointNo(good())).toBe("3");
    expect(
      nextJointNo([line({ jointNo: "A7" }), line({ jointNo: "12" })]),
    ).toBe("13");
  });

  it("moves a line up or down the running order, and stops at the ends", () => {
    expect(moveLine(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
    expect(moveLine(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
    expect(moveLine(["a", "b", "c"], 0, 5)).toEqual(["b", "c", "a"]);
  });
});

describe("demo tally", () => {
  it("is Demo-7's intermediate string, with one short joint and one with no item", () => {
    const t = demoTally();
    const s = summarise(t);
    expect([s.joints, s.totalFt, s.collarFt, s.leftToRunFt]).toEqual([
      121, 4981.02, 4914.83, 18.98,
    ]);
    expect(checkTally(t, { items }).warnings).toEqual([
      "Choose the item for joint 88: without one it can't come off stock when the string is run.",
      "Check the length of joint 57 (4.15 ft, R3 is 34 to 48).",
    ]);
  });
});

describe("suggestItem", () => {
  it("offers the shoe and collar by name, then repeats the last joint's item", () => {
    expect(suggestItem("shoe", [], items)).toBe(shoe);
    expect(suggestItem("collar", [], items)).toBe(collar);
    expect(suggestItem("joint", [], items)).toBeNull();
    expect(suggestItem("joint", good(), items)).toBe(casing);
    expect(suggestItem("pup", good(), items)).toBe(pup);
  });
});
