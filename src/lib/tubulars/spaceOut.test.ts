import { describe, expect, it } from "vitest";
import { demoItems } from "./demoItems";
import { demoLocations, demoMovements } from "./demoStock";
import { demoTally } from "./demoTally";
import { applySpaceOut, planSpaceOut, pupChoices, pupLength } from "./spaceOut";
import { stockLevels } from "./stock";
import { summarise, type TallyInput, type TallyLineInput } from "./tally";

const items = demoItems();
const [, , casing, , , pup, shoe, collar] = items.map((i) => i.id);
const wellLoc = demoLocations()[1].id;
const wellStock = stockLevels(demoMovements()).filter(
  (l) => l.locationId === wellLoc,
);
let n = 0;
const line = (
  lengthFt: number,
  over: Partial<TallyLineInput> = {},
): TallyLineInput => ({
  id: `l${n++}`,
  itemId: casing,
  jointNo: String(n),
  lengthFt,
  kind: "joint",
  note: "",
  ...over,
});
/** Shoe 1.5, a joint, collar 1.5, then the given joints; shoe at `shoe`, hanger at 0. */
const tally = (joints: number[], shoeFt: number): TallyInput => ({
  id: "t",
  sectionId: null,
  stringName: "x",
  targetShoeFt: shoeFt,
  targetHangerFt: 0,
  rkbElevationFt: null,
  lines: [
    line(1.5, { kind: "shoe", itemId: shoe, jointNo: "" }),
    line(40),
    line(1.5, { kind: "collar", itemId: collar, jointNo: "" }),
    ...joints.map((j) => line(j)),
  ],
});
const shape = (p: {
  add: { lengthFt: number; atWell: boolean }[];
  remove: { lengthFt: number }[];
  leftFt: number;
}) => ({
  add: p.add.map((a) => `${a.lengthFt}${a.atWell ? "" : " (order)"}`),
  remove: p.remove.map((r) => r.lengthFt),
  left: p.leftFt,
});

describe("pups", () => {
  it("reads a pup's nominal length", () => {
    expect(pupLength(items[5])).toBe(10);
  });

  it("offers the well's matching pups first, then the standard lengths", () => {
    const { choices, mainItemId } = pupChoices(demoTally(), {
      items,
      wellStock,
    });
    expect(mainItemId).toBe(casing);
    expect(choices[0]).toEqual({
      lengthFt: 10,
      itemId: pup,
      atWell: true,
      max: 2,
    });
    expect(choices.filter((c) => !c.atWell).map((c) => c.lengthFt)).toEqual([
      2, 3, 4, 6, 8, 12, 20,
    ]);
    // The 10 ft standard length is the catalogue pup, not a second choice.
    expect(choices.filter((c) => c.lengthFt === 10)).toHaveLength(1);
  });

  it("counts pups the tally already uses against the well's stock", () => {
    const t = demoTally();
    t.lines.push(line(10, { kind: "pup", itemId: pup, jointNo: "" }));
    expect(pupChoices(t, { items, wellStock }).choices[0]).toMatchObject({
      lengthFt: 10,
      atWell: true,
      max: 1,
    });
  });
});

describe("planSpaceOut", () => {
  it("closes the demo's 18.98 ft gap with the well's 10 ft pup and an 8 ft one to order", () => {
    const s = planSpaceOut(demoTally(), { items, wellStock });
    expect(s.leftFt).toBe(18.98);
    expect(shape(s.plans[0])).toEqual({
      add: ["10", "8 (order)"],
      remove: [],
      left: 0.98,
    });
    expect(s.plans[0]).toMatchObject({
      shoeFt: 4999.02,
      withinTolerance: true,
    });
    expect(s.plans).toHaveLength(3);
    expect(s.plans.every((p) => p.withinTolerance && p.leftFt >= 0)).toBe(true);
  });

  it("leaves a joint on the rack when the string is too long", () => {
    // 1.5 + 40 + 1.5 + 41 + 42.3 = 126.3 ft for a 110 ft shoe: 16.3 ft too long.
    const s = planSpaceOut(tally([41, 42.3], 110), { items, wellStock });
    expect(s.leftFt).toBe(-16.3);
    expect(shape(s.plans[0])).toEqual({
      add: ["10", "10", "6 (order)"],
      remove: [42.3],
      left: 0,
    });
    expect(shape(s.plans[1])).toEqual({
      add: ["10", "10", "4 (order)"],
      remove: [41],
      left: 0.7,
    });
  });

  it("never takes a shoe-track joint out", () => {
    const s = planSpaceOut(tally([41, 42.3], 110), { items, wellStock });
    const shoeTrack = "l" + (n - 4); // the 40 ft joint between shoe and collar
    expect(s.plans.flatMap((p) => p.remove.map((r) => r.lineId))).not.toContain(
      shoeTrack,
    );
  });

  it("says when the string already lands within tolerance, and when depths are missing", () => {
    expect(planSpaceOut(tally([41], 85), { items, wellStock })).toMatchObject({
      leftFt: 1,
      spacedOut: true,
      plans: [],
    });
    expect(
      planSpaceOut(
        { ...tally([41], 85), targetHangerFt: null },
        { items, wellStock },
      ).leftFt,
    ).toBeNull();
  });

  it("widens with the tolerance", () => {
    expect(
      planSpaceOut(tally([41], 90), { items, wellStock, toleranceFt: 6 })
        .spacedOut,
    ).toBe(true);
  });

  it("offers nothing when the gap is smaller than any pup", () => {
    const s = planSpaceOut(tally([41], 84.5), {
      items,
      wellStock,
      toleranceFt: 0.1,
    });
    expect(s).toMatchObject({ leftFt: 0.5, spacedOut: false, plans: [] });
  });

  it("puts the closest first when nothing lands within tolerance", () => {
    // 25.5 ft short: no set of whole-foot pups closes it to 0.1 ft.
    const s = planSpaceOut(tally([41], 84 + 25.5), {
      items,
      wellStock,
      toleranceFt: 0.1,
    });
    expect(s.plans[0]).toMatchObject({ leftFt: 0.5, withinTolerance: false });
  });
});

describe("applySpaceOut", () => {
  it("drops the joints left out and puts the pups just below the top joint, to be measured", () => {
    const t = demoTally();
    const plan = planSpaceOut(t, { items, wellStock }).plans[0];
    let k = 0;
    const lines = applySpaceOut(t.lines, plan, () => `new${k++}`);
    expect(lines).toHaveLength(t.lines.length + 2);
    expect(lines.slice(-3).map((l) => [l.kind, l.lengthFt])).toEqual([
      ["pup", 10],
      ["pup", 8],
      ["joint", 40.7],
    ]);
    expect(lines.at(-2)!.note).toMatch(/measure/);
    expect(summarise({ ...t, lines }).leftToRunFt).toBe(0.98);
  });
});
