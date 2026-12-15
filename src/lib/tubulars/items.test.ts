import { describe, expect, it } from "vitest";
import {
  checkItem,
  cleanupBacklog,
  normaliseGrade,
  parseOd,
  standardName,
  wallFromWeight,
  type Item,
  type ItemInput,
} from "./items";

const casing = (over: Partial<ItemInput> = {}): ItemInput => ({
  type: "casing",
  odIn: 9.625,
  weightLbft: 47,
  grade: "L80",
  connection: "BTC",
  range: "R3",
  description: "",
  ...over,
});

describe("parseOd", () => {
  it("reads sizes the way the rack is marked", () => {
    expect(parseOd("9-5/8")).toBe(9.625);
    expect(parseOd('9 5/8"')).toBe(9.625);
    expect(parseOd("13-3/8 in")).toBe(13.375);
    expect(parseOd("20")).toBe(20);
    expect(parseOd("2.875")).toBe(2.875);
  });

  it("refuses what isn't a size", () => {
    expect(parseOd("")).toBeNull();
    expect(parseOd("big")).toBeNull();
    expect(parseOd("9-8/5")).toBeNull();
    expect(parseOd("1/0")).toBeNull();
  });
});

describe("standardName", () => {
  it("names pipe one way however it was typed", () => {
    expect(standardName(casing())).toBe('9-5/8" 47 lb/ft L80 BTC casing, R3');
    expect(
      standardName(
        casing({ grade: "l-80", connection: " btc ", weightLbft: 47.0 }),
      ),
    ).toBe('9-5/8" 47 lb/ft L80 BTC casing, R3');
    expect(
      standardName(
        casing({
          type: "tubing",
          odIn: 2.875,
          weightLbft: 6.5,
          grade: "N80",
          connection: "eue",
          range: "R2",
        }),
      ),
    ).toBe('2-7/8" 6.5 lb/ft N80 EUE tubing, R2');
  });

  it("names pups, crossovers and accessories", () => {
    expect(
      standardName(casing({ type: "pup", range: "", description: "10 ft" })),
    ).toBe('9-5/8" 47 lb/ft L80 BTC pup joint, 10 ft');
    expect(
      standardName(
        casing({
          type: "crossover",
          weightLbft: null,
          grade: "",
          connection: "BTC x VAM TOP",
          range: "",
        }),
      ),
    ).toBe('9-5/8" BTC x VAM TOP crossover');
    expect(
      standardName(
        casing({
          type: "accessory",
          weightLbft: null,
          grade: "",
          range: "",
          description: "float shoe",
        }),
      ),
    ).toBe('9-5/8" BTC float shoe');
  });

  it("keeps a premium connection's own spelling and an unknown grade as typed", () => {
    expect(normaliseGrade("p 110")).toBe("P110");
    expect(normaliseGrade("13Cr-80")).toBe("13Cr-80");
    expect(standardName(casing({ connection: "VAM  TOP" }))).toBe(
      '9-5/8" 47 lb/ft L80 VAM TOP casing, R3',
    );
  });

  it("falls back to the description when there's no size", () => {
    expect(
      standardName(
        casing({ odIn: null, description: "  Old 9 5/8 casing from Rig 7 " }),
      ),
    ).toBe("Old 9 5/8 casing from Rig 7");
  });
});

describe("wallFromWeight", () => {
  it("gives about the API wall for a standard weight (nominal weight includes the couplings)", () => {
    expect(wallFromWeight(9.625, 47)!).toBeCloseTo(0.472, 1);
    expect(wallFromWeight(13.375, 68)!).toBeCloseTo(0.48, 1);
  });

  it("finds no wall heavier than a solid bar", () => {
    expect(wallFromWeight(2.375, 50)).toBeNull();
  });
});

describe("checkItem", () => {
  it("passes standard pipe with nothing to say", () => {
    for (const item of [
      casing(),
      casing({ odIn: 20, weightLbft: 94, grade: "K55" }),
      casing({ odIn: 13.375, weightLbft: 68, grade: "N80" }),
      casing({ odIn: 7, weightLbft: 38, grade: "P110" }),
      casing({
        type: "tubing",
        odIn: 2.375,
        weightLbft: 4.6,
        grade: "J55",
        connection: "EUE",
      }),
      casing({
        type: "tubing",
        odIn: 1.05,
        weightLbft: 1.14,
        grade: "J55",
        connection: "NUE",
      }),
    ]) {
      expect(checkItem(item), standardName(item)).toEqual({
        errors: [],
        warnings: [],
      });
    }
  });

  it('warns that 9-5/8" at 13.38 lb/ft is too thin to be pipe', () => {
    expect(checkItem(casing({ weightLbft: 13.38 })).warnings).toEqual([
      '9-5/8" at 13.38 lb/ft would have a 0.13" wall, too thin for pipe: check the size and the weight.',
    ]);
    expect(
      checkItem(casing({ odIn: 2.375, type: "tubing", weightLbft: 47 }))
        .warnings,
    ).toContain(
      '47 lb/ft is too heavy for 2-3/8" pipe: check the size and the weight.',
    );
  });

  it("warns on sizes, grades and missing parts, without blocking", () => {
    expect(checkItem(casing({ odIn: 9.5 })).warnings).toContain(
      "9-1/2\" isn't an API casing size.",
    );
    expect(
      checkItem(casing({ odIn: 2.875, weightLbft: 6.5 })).warnings,
    ).toContain('2-7/8" is a tubing size, not casing.');
    expect(checkItem(casing({ type: "tubing" })).warnings).toContain(
      '9-5/8" is larger than tubing: is it casing?',
    );
    expect(checkItem(casing({ grade: "L8O" })).warnings).toContain(
      "L8O isn't an API 5CT grade: check the spelling, or keep it if it's a proprietary grade.",
    );
    expect(
      checkItem(casing({ weightLbft: null, connection: "" })).warnings,
    ).toContain("No weight or connection.");
    expect(
      checkItem(
        casing({ type: "accessory", weightLbft: null, grade: "", range: "" }),
      ).warnings,
    ).toContain(
      "Say what the accessory is, such as float shoe or float collar.",
    );
    expect(
      checkItem(casing({ weightLbft: 13.38, grade: "L8O" })).errors,
    ).toEqual([]);
  });

  it("takes free text, flagged for cleanup", () => {
    const c = checkItem(
      casing({ odIn: null, description: "Mixed 9-5/8 from the old yard" }),
    );
    expect(c.errors).toEqual([]);
    expect(c.warnings).toEqual([
      "Free text: add the size, weight, grade and connection when you know them.",
    ]);
    expect(checkItem(casing({ odIn: null, description: " " })).errors).toEqual([
      "Enter the size, or describe the item.",
    ]);
  });

  it("blocks a duplicate however it's typed, but not the item itself", () => {
    const catalogue = [
      { id: "a", standardName: '9-5/8" 47 lb/ft L80 BTC casing, R3' },
    ];
    expect(
      checkItem(casing({ grade: "l-80", connection: "btc" }), catalogue).errors,
    ).toEqual([
      '9-5/8" 47 lb/ft L80 BTC casing, R3 is already in the catalogue.',
    ]);
    expect(checkItem(casing(), catalogue, "a").errors).toEqual([]);
    expect(checkItem(casing({ range: "R2" }), catalogue).errors).toEqual([]);
  });
});

describe("cleanupBacklog", () => {
  it("lists only the items that need attention, with why", () => {
    const item = (id: string, over: Partial<ItemInput>): Item => {
      const i = casing(over);
      return { ...i, id, standardName: standardName(i) };
    };
    const backlog = cleanupBacklog([
      item("a", {}),
      item("b", { weightLbft: 13.38 }),
      item("c", { odIn: null, description: "Old pipe" }),
    ]);
    expect(backlog.map((b) => b.item.id)).toEqual(["b", "c"]);
    expect(backlog[1].warnings[0]).toMatch(/^Free text/);
  });
});

describe("demo items", () => {
  it("are all unique, with exactly the two planted for cleanup", async () => {
    const { demoItems } = await import("./demoItems");
    const items = demoItems();
    for (const i of items)
      expect(checkItem(i, items, i.id).errors, i.standardName).toEqual([]);
    expect(cleanupBacklog(items).map((b) => b.item.id.slice(-2))).toEqual([
      "10",
      "11",
    ]);
  });
});
