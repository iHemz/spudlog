/**
 * The demo company's yards and pipe movements, over demoItems(): a yard that
 * supplies Demo-7, an inspection vendor, and a few records that show the
 * flags (casing low in the yard, and tubing below zero from a missing receipt).
 */
import { demoItems } from "./demoItems";
import type { Location, Movement } from "./stock";

export const DEMO_WELL_LOCATION_WELL_ID =
  "00000000-0000-4000-8000-000000000001";
const id = (n: number) =>
  `00000000-0000-4000-b000-${String(n).padStart(12, "0")}`;

export function demoLocations(): Location[] {
  return [
    { id: id(1), name: "Onne yard", kind: "yard", wellId: null },
    {
      id: id(2),
      name: "Demo-7",
      kind: "well",
      wellId: DEMO_WELL_LOCATION_WELL_ID,
    },
    {
      id: id(3),
      name: "Coastal Pipe Inspection",
      kind: "vendor",
      wellId: null,
    },
  ];
}

export function demoMovements(): Movement[] {
  const [
    conductor,
    surface,
    intermediate,
    production,
    tubing,
    pup,
    shoe,
    collar,
  ] = demoItems().map((i) => i.id);
  const [yard, well, vendor] = demoLocations().map((l) => l.id);
  let n = 100;
  const m = (
    over: Partial<Movement> &
      Pick<Movement, "itemId" | "kind" | "joints" | "movedOn">,
  ): Movement => ({
    id: id(n++),
    fromLocationId: null,
    toLocationId: null,
    lengthFt: null,
    reference: "",
    note: "",
    tallyId: null,
    ...over,
  });
  return [
    m({
      itemId: conductor,
      kind: "correction",
      toLocationId: yard,
      joints: 12,
      lengthFt: 480,
      movedOn: "2026-11-20",
      note: "Opening stock, imported from the stock sheet",
    }),
    m({
      itemId: surface,
      kind: "receipt",
      toLocationId: yard,
      joints: 40,
      lengthFt: 1640,
      movedOn: "2026-11-22",
      reference: "WB-2201",
    }),
    m({
      itemId: intermediate,
      kind: "receipt",
      toLocationId: yard,
      joints: 160,
      lengthFt: 6600,
      movedOn: "2026-11-24",
      reference: "WB-2214",
    }),
    m({
      itemId: production,
      kind: "receipt",
      toLocationId: yard,
      joints: 210,
      lengthFt: 8610,
      movedOn: "2026-11-24",
      reference: "WB-2215",
    }),
    m({
      itemId: tubing,
      kind: "receipt",
      toLocationId: yard,
      joints: 280,
      lengthFt: 8400,
      movedOn: "2026-11-25",
      reference: "WB-2230",
    }),
    m({
      itemId: pup,
      kind: "receipt",
      toLocationId: yard,
      joints: 4,
      lengthFt: 40,
      movedOn: "2026-11-25",
      reference: "WB-2230",
    }),
    m({
      itemId: shoe,
      kind: "receipt",
      toLocationId: yard,
      joints: 2,
      movedOn: "2026-11-25",
      reference: "WB-2230",
    }),
    m({
      itemId: collar,
      kind: "receipt",
      toLocationId: yard,
      joints: 2,
      movedOn: "2026-11-25",
      reference: "WB-2230",
    }),
    m({
      itemId: conductor,
      kind: "transfer",
      fromLocationId: yard,
      toLocationId: well,
      joints: 3,
      lengthFt: 120,
      movedOn: "2026-11-28",
      reference: "WB-2301",
    }),
    m({
      itemId: surface,
      kind: "transfer",
      fromLocationId: yard,
      toLocationId: well,
      joints: 38,
      lengthFt: 1558,
      movedOn: "2026-11-29",
      reference: "WB-2302",
    }),
    m({
      itemId: intermediate,
      kind: "transfer",
      fromLocationId: yard,
      toLocationId: well,
      joints: 152,
      lengthFt: 6270,
      movedOn: "2026-12-08",
      reference: "WB-2340",
    }),
    m({
      itemId: intermediate,
      kind: "reject",
      fromLocationId: well,
      toLocationId: vendor,
      joints: 3,
      lengthFt: 123.8,
      movedOn: "2026-12-10",
      note: "Damaged pin threads",
    }),
    m({
      itemId: pup,
      kind: "transfer",
      fromLocationId: yard,
      toLocationId: well,
      joints: 2,
      lengthFt: 20,
      movedOn: "2026-12-08",
      reference: "WB-2340",
    }),
    m({
      itemId: shoe,
      kind: "transfer",
      fromLocationId: yard,
      toLocationId: well,
      joints: 1,
      movedOn: "2026-12-08",
      reference: "WB-2340",
    }),
    m({
      itemId: collar,
      kind: "transfer",
      fromLocationId: yard,
      toLocationId: well,
      joints: 1,
      movedOn: "2026-12-08",
      reference: "WB-2340",
    }),
    // Sent before its receipt was entered: shows as below zero in the yard.
    m({
      itemId: tubing,
      kind: "transfer",
      fromLocationId: yard,
      toLocationId: well,
      joints: 300,
      lengthFt: 9000,
      movedOn: "2026-12-12",
      reference: "WB-2366",
    }),
  ];
}
