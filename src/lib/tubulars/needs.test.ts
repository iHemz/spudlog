import { describe, expect, it } from "vitest";
import { demoItems } from "./demoItems";
import { demoNeeds } from "./demoNeeds";
import { demoLocations, demoMovements } from "./demoStock";
import { coverage, shortages, suggestJoints, type StringNeed } from "./needs";
import { stockLevels, type Movement } from "./stock";

const items = demoItems();
const [, surface, intermediate, production, tubing] = items.map((i) => i.id);
const locations = demoLocations();
const [yard, wellLoc] = locations.map((l) => l.id);
const WELL = "00000000-0000-4000-8000-000000000001";
const demo = (movements: Movement[] = demoMovements()) => {
  const levels = stockLevels(movements);
  const rows = coverage(demoNeeds(), { locations, levels, movements });
  return { rows, levels, short: shortages(rows, { locations, levels }) };
};

describe("coverage", () => {
  it("counts what is at the well against each need", () => {
    const { rows } = demo();
    expect(
      rows.map((r) => [r.itemId, r.needed, r.atWell, r.run, r.toSupply]),
    ).toEqual([
      [surface, 31, 38, 0, 0],
      [intermediate, 129, 149, 0, 0],
      [production, 218, 0, 0, 218],
      [tubing, 333, 300, 0, 33],
    ]);
  });

  it("counts joints already run in the well, and adds needs of the same item", () => {
    const run: Movement = {
      id: "r",
      itemId: production,
      fromLocationId: wellLoc,
      toLocationId: null,
      kind: "run",
      joints: 20,
      lengthFt: 820,
      movedOn: "2026-12-14",
      reference: "",
      note: "",
      tallyId: "t",
    };
    const extra: StringNeed = {
      id: "x",
      wellId: WELL,
      sectionId: null,
      itemId: production,
      jointsNeeded: 2,
    };
    const movements = [...demoMovements(), run];
    const levels = stockLevels(movements);
    const row = coverage([...demoNeeds(), extra], {
      locations,
      levels,
      movements,
    }).find((r) => r.itemId === production)!;
    // The run takes 20 off the well (0 → -20, counted as none) and covers 20 of the 220 needed.
    expect([
      row.needs.length,
      row.needed,
      row.atWell,
      row.run,
      row.toSupply,
    ]).toEqual([2, 220, 0, 20, 200]);
  });

  it("treats a well with no location yet as holding nothing", () => {
    const need: StringNeed = {
      id: "n",
      wellId: "other",
      sectionId: null,
      itemId: surface,
      jointsNeeded: 10,
    };
    const levels = stockLevels(demoMovements());
    expect(
      coverage([need], { locations, levels, movements: [] })[0],
    ).toMatchObject({ atWell: 0, toSupply: 10 });
  });
});

describe("shortages", () => {
  it("orders what the yards can't supply, the biggest first", () => {
    const { short } = demo();
    expect(
      short.map((s) => [s.itemId, s.toSupply, s.inYards, s.shortBy]),
    ).toEqual([
      // The yard shows tubing below zero (a missing receipt): counted as none.
      [tubing, 33, 0, 33],
      [production, 218, 210, 8],
    ]);
    expect(short[1].byWell).toEqual([{ wellId: WELL, joints: 218 }]);
  });

  it("lists items the yards cover with nothing to order", () => {
    const need: StringNeed = {
      id: "n",
      wellId: WELL,
      sectionId: null,
      itemId: production,
      jointsNeeded: 100,
    };
    const levels = stockLevels(demoMovements());
    const rows = coverage([need], {
      locations,
      levels,
      movements: demoMovements(),
    });
    expect(shortages(rows, { locations, levels })).toEqual([
      {
        itemId: production,
        byWell: [{ wellId: WELL, joints: 100 }],
        toSupply: 100,
        inYards: 210,
        shortBy: 0,
      },
    ]);
    void yard;
  });
});

describe("suggestJoints", () => {
  it("sizes a string from its length, the middle of the range and 5% spare", () => {
    expect(suggestJoints(5000, items[2])).toEqual({ joints: 129, jointFt: 41 }); // 9-5/8" R3: 5000 / 41 × 1.05, rounded up
    expect(suggestJoints(9500, items[4])).toEqual({ joints: 333, jointFt: 30 }); // 3-1/2" tubing R2
    expect(suggestJoints(1200, items[1], 0)).toEqual({
      joints: 30,
      jointFt: 41,
    });
  });

  it("has nothing to suggest for items without a range or a length", () => {
    expect(suggestJoints(1000, items[6])).toBeNull();
    expect(suggestJoints(0, items[2])).toBeNull();
  });
});
