import { describe, expect, it } from "vitest";
import { standardName, type Item, type ItemInput } from "./items";
import {
  checkMovement,
  stockLevels,
  stockTable,
  type Location,
  type Movement,
  type MovementInput,
} from "./stock";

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
const tubing = mk("t", {
  type: "tubing",
  odIn: 3.5,
  weightLbft: 9.2,
  grade: "L80",
  connection: "EUE",
  range: "R2",
  description: "",
});
const items = [casing, tubing];

const yard: Location = {
  id: "y",
  name: "Onne yard",
  kind: "yard",
  wellId: null,
};
const well: Location = { id: "w", name: "Demo-7", kind: "well", wellId: "w7" };
const vendor: Location = {
  id: "v",
  name: "Inspection vendor",
  kind: "vendor",
  wellId: null,
};
const locations = [yard, well, vendor];

let n = 0;
const move = (over: Partial<Movement>): Movement => ({
  id: `m${n++}`,
  itemId: "c",
  fromLocationId: null,
  toLocationId: "y",
  kind: "receipt",
  joints: 0,
  lengthFt: null,
  movedOn: "2026-12-20",
  reference: "",
  note: "",
  tallyId: null,
  ...over,
});

const history = [
  move({ joints: 160, lengthFt: 6600 }),
  move({
    kind: "transfer",
    fromLocationId: "y",
    toLocationId: "w",
    joints: 150,
    lengthFt: 6187.5,
  }),
  move({
    kind: "reject",
    fromLocationId: "w",
    toLocationId: "v",
    joints: 2,
    lengthFt: 82.5,
  }),
  move({ itemId: "t", joints: 300, lengthFt: null }),
];

describe("stockLevels", () => {
  it("sums each movement in at its destination and out at its source", () => {
    const levels = stockLevels(history);
    const at = (item: string, loc: string) =>
      levels.find((l) => l.itemId === item && l.locationId === loc);
    expect(at("c", "y")).toMatchObject({
      joints: 10,
      lengthFt: 412.5,
      lengthKnown: true,
    });
    expect(at("c", "w")).toMatchObject({ joints: 148, lengthFt: 6105 });
    expect(at("c", "v")).toMatchObject({ joints: 2, lengthFt: 82.5 });
    expect(at("t", "y")).toMatchObject({ joints: 300, lengthKnown: false });
  });

  it("drops a location once it's emptied", () => {
    const levels = stockLevels([
      ...history,
      move({
        kind: "transfer",
        fromLocationId: "y",
        toLocationId: "w",
        joints: 10,
        lengthFt: 412.5,
      }),
    ]);
    expect(
      levels.find((l) => l.itemId === "c" && l.locationId === "y"),
    ).toBeUndefined();
  });

  it("subtracts a correction that takes stock away", () => {
    const levels = stockLevels([
      ...history,
      move({
        kind: "correction",
        fromLocationId: "y",
        toLocationId: null,
        joints: 1,
        lengthFt: 41.25,
        note: "Recount",
      }),
    ]);
    expect(
      levels.find((l) => l.itemId === "c" && l.locationId === "y"),
    ).toMatchObject({ joints: 9, lengthFt: 371.25 });
  });
});

describe("checkMovement", () => {
  const ctx = {
    items,
    locations,
    levels: stockLevels(history),
    today: "2026-12-23",
  };
  const input = (over: Partial<MovementInput>): MovementInput => ({
    itemId: "c",
    fromLocationId: "y",
    toLocationId: "w",
    kind: "transfer",
    joints: 5,
    lengthFt: 206,
    movedOn: "2026-12-22",
    reference: "WB-104",
    note: "",
    ...over,
  });

  it("passes a transfer the yard can cover", () => {
    expect(checkMovement(input({}), ctx)).toEqual({ errors: [], warnings: [] });
  });

  it("blocks movements with the wrong ends", () => {
    expect(checkMovement(input({ kind: "receipt" }), ctx).errors).toContain(
      "A receipt comes from outside the company's stock: leave From empty.",
    );
    expect(checkMovement(input({ toLocationId: null }), ctx).errors).toContain(
      "Choose where the pipe goes.",
    );
    expect(checkMovement(input({ toLocationId: "y" }), ctx).errors).toContain(
      "From and To are the same place.",
    );
    expect(checkMovement(input({ kind: "correction" }), ctx).errors).toEqual([
      "A correction adds to one location or takes from one.",
      "Say why the stock is corrected.",
    ]);
    expect(
      checkMovement(input({ kind: "run", toLocationId: null }), ctx).errors,
    ).toContain("Runs are recorded from the well's tally.");
  });

  it("blocks counts that aren't counts", () => {
    expect(checkMovement(input({ joints: 2.5 }), ctx).errors).toContain(
      "Joints must be a whole number.",
    );
    expect(
      checkMovement(input({ joints: 0, lengthFt: null }), ctx).errors,
    ).toContain("Enter the joints, the length, or both.");
    expect(checkMovement(input({ itemId: "x" }), ctx).errors).toContain(
      "Choose the item.",
    );
  });

  it("warns, without blocking, when the yard doesn't hold that many", () => {
    const c = checkMovement(input({ joints: 12, lengthFt: 495 }), ctx);
    expect(c.errors).toEqual([]);
    expect(c.warnings).toEqual([
      "Onne yard holds 10 joints of this item; taking 12 leaves -2. Record the receipt first, or check the count.",
    ]);
  });

  it("warns when the joints are too short or long for their range", () => {
    expect(
      checkMovement(input({ joints: 5, lengthFt: 60.5 }), ctx).warnings,
    ).toEqual([
      "12.1 ft a joint is outside R3 casing (34 to 48 ft): check the joints and the length.",
    ]);
    expect(
      checkMovement(
        input({
          itemId: "t",
          kind: "receipt",
          fromLocationId: null,
          joints: 10,
          lengthFt: 300,
        }),
        ctx,
      ).warnings,
    ).toEqual([]);
    expect(
      checkMovement(
        input({
          itemId: "t",
          kind: "receipt",
          fromLocationId: null,
          joints: 10,
          lengthFt: 400,
        }),
        ctx,
      ).warnings[0],
    ).toMatch(/40 ft a joint is outside R2 tubing \(28 to 32 ft\)/);
  });

  it("warns about a date in the future", () => {
    expect(
      checkMovement(input({ movedOn: "2027-01-02" }), ctx).warnings,
    ).toEqual(["The date is in the future."]);
  });
});

describe("stockTable", () => {
  it("lists each item with stock, yards first, and flags low and negative stock", () => {
    const levels = stockLevels([
      ...history,
      move({
        itemId: "t",
        kind: "transfer",
        fromLocationId: "y",
        toLocationId: "w",
        joints: 320,
      }),
    ]);
    const rows = stockTable(items, locations, levels, 20);
    const c = rows.find((r) => r.item.id === "c")!;
    expect(c.at.map((a) => a.location.name)).toEqual([
      "Onne yard",
      "Demo-7",
      "Inspection vendor",
    ]);
    expect(c).toMatchObject({
      joints: 160,
      lengthFt: 6600,
      yardJoints: 10,
      low: true,
      negative: false,
      lengthKnown: true,
    });
    const t = rows.find((r) => r.item.id === "t")!;
    expect(t).toMatchObject({
      yardJoints: -20,
      negative: true,
      lengthKnown: false,
    });
  });

  it("leaves out items that never had stock", () => {
    expect(
      stockTable(items, locations, stockLevels(history.slice(0, 1)), 0).map(
        (r) => r.item.id,
      ),
    ).toEqual(["c"]);
  });
});

describe("locationChoices", () => {
  it("adds each well without a location, yards first", async () => {
    const { locationChoices } = await import("./stock");
    const choices = locationChoices(
      [well, yard],
      [
        { id: "w7", name: "Demo-7" },
        { id: "w8", name: "Demo-8" },
      ],
    );
    expect(choices.map((c) => [c.id, c.name])).toEqual([
      ["y", "Onne yard"],
      ["w", "Demo-7"],
      ["well:w8", "Demo-8"],
    ]);
  });
});

describe("demo stock", () => {
  it("shows the yard low on what went to Demo-7, and tubing below zero", async () => {
    const { demoItems } = await import("./demoItems");
    const { demoLocations, demoMovements } = await import("./demoStock");
    const rows = stockTable(
      demoItems(),
      demoLocations(),
      stockLevels(demoMovements()),
      10,
    );
    const flag = (r: (typeof rows)[number]) =>
      r.negative ? "negative" : r.low ? "low" : "ok";
    expect(
      Object.fromEntries(
        rows.map((r) => [
          r.item.standardName,
          [r.joints, r.yardJoints, flag(r)],
        ]),
      ),
    ).toEqual({
      '20" 94 lb/ft K55 BTC casing, R3': [12, 9, "low"],
      '13-3/8" 68 lb/ft N80 BTC casing, R3': [40, 2, "low"],
      '9-5/8" 47 lb/ft L80 BTC casing, R3': [160, 8, "low"],
      '7" 29 lb/ft L80 LTC casing, R3': [210, 210, "ok"],
      '3-1/2" 9.2 lb/ft L80 EUE tubing, R2': [280, -20, "negative"],
      '9-5/8" 47 lb/ft L80 BTC pup joint, 10 ft': [4, 2, "ok"],
      '9-5/8" BTC float shoe': [2, 1, "ok"],
      '9-5/8" BTC float collar': [2, 1, "ok"],
    });
  });
});

describe("countOf", () => {
  it("counts pipe in joints and accessories in pieces", async () => {
    const { countOf } = await import("./stock");
    expect(countOf("casing", 12)).toBe("12 joints");
    expect(countOf("pup", 1, true)).toBe("1 jt");
    expect(countOf("accessory", 2)).toBe("2 pieces");
    expect(countOf("crossover", 1, true)).toBe("1 pc");
  });
});
