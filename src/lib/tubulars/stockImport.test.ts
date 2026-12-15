import { describe, expect, it } from "vitest";
import { standardName, type Item, type ItemInput } from "./items";
import { stockLevels, type Location } from "./stock";
import {
  parseItemText,
  planStockImport,
  STOCK_CSV_TEMPLATE,
} from "./stockImport";

const mk = (id: string, input: ItemInput): Item => ({
  ...input,
  id,
  standardName: standardName(input),
});
const casing = mk("c", {
  type: "casing",
  odIn: 9.625,
  weightLbft: 47,
  grade: "L80",
  connection: "BTC",
  range: "R3",
  description: "",
});
const yard: Location = {
  id: "y",
  name: "Onne yard",
  kind: "yard",
  wellId: null,
};
const ctx = {
  items: [casing],
  locations: [yard],
  wells: [{ id: "w7", name: "Demo-7" }],
  levels: stockLevels([]),
  defaultLocationId: null,
};

describe("parseItemText", () => {
  it("reads an item written in one cell", () => {
    expect(parseItemText('9-5/8" 47# L-80 BTC R3')).toEqual({
      type: "casing",
      odIn: 9.625,
      weightLbft: 47,
      grade: "L80",
      connection: "BTC",
      range: "R3",
      description: "",
    });
    expect(parseItemText("3-1/2 9.2ppf N80 EUE")).toMatchObject({
      type: "tubing",
      odIn: 3.5,
      weightLbft: 9.2,
      grade: "N80",
      connection: "EUE",
    });
    expect(parseItemText("13 3/8in 68 lb/ft K55 BTC casing")).toMatchObject({
      type: "casing",
      odIn: 13.375,
      weightLbft: 68,
    });
    expect(parseItemText('9-5/8" 47# L80 BTC pup')).toMatchObject({
      type: "pup",
    });
  });

  it("gives up without a size and a weight", () => {
    expect(parseItemText("Mixed 13-3/8 from Rig 7")).toBeNull();
    expect(parseItemText("9-5/8 L80 BTC")).toBeNull();
  });
});

describe("planStockImport", () => {
  it("matches the catalogue and locations, and lists what it will add", () => {
    const plan = planStockImport(STOCK_CSV_TEMPLATE, ctx);
    expect(plan.errors).toEqual([]);
    expect(
      plan.rows.map((r) => [
        r.row,
        r.itemId,
        r.locationId,
        r.locationName,
        r.joints,
        r.lengthFt,
      ]),
    ).toEqual([
      [2, "c", "y", "Onne yard", 120, 4980.5],
      [3, "c", null, "Demo-7", 24, null],
      [4, null, "y", "Onne yard", 6, null],
    ]);
    expect(plan.newItems).toEqual(["Mixed 13-3/8 from Rig 7"]);
    expect(plan.newLocations).toEqual(["Demo-7 (well)"]);
    expect(plan.rows[1].newLocationWellId).toBe("w7");
    expect(plan.rows[2].warnings).toEqual([
      "New item: Free text: add the size, weight, grade and connection when you know them.",
    ]);
  });

  it("adds an unknown location as a yard, once", () => {
    const plan = planStockImport(
      "item,location,joints\n9-5/8 47# L80 BTC R3,Port Harcourt base,10\n9-5/8 47# L80 BTC R3,port harcourt base,4",
      ctx,
    );
    expect(plan.newLocations).toEqual(["Port Harcourt base (yard)"]);
    expect(plan.rows.map((r) => r.itemId)).toEqual(["c", "c"]);
  });

  it("uses the chosen location when the sheet has none", () => {
    expect(
      planStockImport("item,joints\n9-5/8 47# L80 BTC R3,10", ctx).errors,
    ).toEqual([
      "The sheet has no location column: choose where this stock is.",
    ]);
    expect(
      planStockImport("item,joints\n9-5/8 47# L80 BTC R3,10", {
        ...ctx,
        defaultLocationId: "y",
      }).rows[0],
    ).toMatchObject({ locationId: "y", joints: 10 });
  });

  it("warns when the location already holds the item", () => {
    const levels = stockLevels([
      {
        itemId: "c",
        fromLocationId: null,
        toLocationId: "y",
        joints: 40,
        lengthFt: null,
      },
    ]);
    expect(
      planStockImport("item,location,jts\n9-5/8 47# L80 BTC R3,Onne yard,10", {
        ...ctx,
        levels,
      }).rows[0].warnings,
    ).toEqual([
      "Onne yard already holds 40 joints of this item; this adds 10.",
    ]);
  });

  it("refuses rows it can't read, keeping the rest", () => {
    const plan = planStockImport(
      "size,weight,location,joints\n9-5/8,47,Onne yard,ten\nnine,47,Onne yard,4\n9-5/8,47,Onne yard,3.5\n7,29,Onne yard,12",
      ctx,
    );
    expect(plan.errors).toEqual([
      'Row 2: "ten" isn\'t a number of joints.',
      'Row 3: "nine" isn\'t a size (use 9-5/8 or 9.625).',
      'Row 4: "3.5" isn\'t a number of joints.',
    ]);
    expect(plan.rows.map((r) => r.itemName)).toEqual(['7" 29 lb/ft casing']);
  });

  it("needs joints and some way to name the item", () => {
    expect(planStockImport("item,location\nx,y", ctx).errors).toEqual([
      "The header needs a joints column.",
    ]);
    expect(planStockImport("location,joints\ny,1", ctx).errors).toEqual([
      "The header needs an item column, or size, weight, grade and connection columns.",
    ]);
  });
});
