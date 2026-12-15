/**
 * The demo company's pipe catalogue: what a land well's yard holds, plus two
 * records left for cleanup (a typing slip and an old free-text entry).
 */
import { standardName, type Item, type ItemInput } from "./items";

const item = (n: number, input: ItemInput): Item => ({
  ...input,
  id: `00000000-0000-4000-a000-${String(n).padStart(12, "0")}`,
  standardName: standardName(input),
});
const pipe = (
  type: ItemInput["type"],
  odIn: number,
  weightLbft: number | null,
  grade: string,
  connection: string,
  range: ItemInput["range"] = "",
  description = "",
): ItemInput => ({
  type,
  odIn,
  weightLbft,
  grade,
  connection,
  range,
  description,
});

export function demoItems(): Item[] {
  return [
    item(1, pipe("casing", 20, 94, "K55", "BTC", "R3")),
    item(2, pipe("casing", 13.375, 68, "N80", "BTC", "R3")),
    item(3, pipe("casing", 9.625, 47, "L80", "BTC", "R3")),
    item(4, pipe("casing", 7, 29, "L80", "LTC", "R3")),
    item(5, pipe("tubing", 3.5, 9.2, "L80", "EUE", "R2")),
    item(6, pipe("pup", 9.625, 47, "L80", "BTC", "", "10 ft")),
    item(7, pipe("accessory", 9.625, null, "", "BTC", "", "float shoe")),
    item(8, pipe("accessory", 9.625, null, "", "BTC", "", "float collar")),
    item(9, pipe("crossover", 13.375, null, "", "BTC x LTC")),
    // For cleanup: 13.38 typed in the weight column, and a free-text line from the old sheet.
    item(10, pipe("casing", 9.625, 13.38, "L80", "BTC", "R3", "from Rig 7")),
    item(11, {
      type: "casing",
      odIn: null,
      weightLbft: null,
      grade: "",
      connection: "",
      range: "",
      description: "9 5/8 mixed weights, old yard",
    }),
  ];
}
