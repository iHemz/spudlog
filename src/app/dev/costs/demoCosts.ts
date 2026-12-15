import type { Contract, Vendor } from "@/lib/costs/contracts";
import type { CostLine } from "@/lib/costs/costLines";

/** Invented vendors and contracts for the cost playgrounds. */
export const DEMO_WELL_ID = "00000000-0000-4000-8000-000000000001";
export const demoVendors: Vendor[] = [
  { id: "00000000-0000-4000-8000-0000000000a1", name: "Atlas Rig Services", serviceType: "Rig" },
  { id: "00000000-0000-4000-8000-0000000000a2", name: "Kestrel Fluids", serviceType: "Mud" },
];
export const demoContracts: Contract[] = [
  {
    id: "00000000-0000-4000-8000-0000000000c1",
    vendorId: demoVendors[0].id,
    wellId: DEMO_WELL_ID,
    bucket: "rig",
    description: "Rig 12, land rig",
    dayRate: 18000,
    standbyRate: 15000,
    unitRates: { "rig move": 120000 },
    contractValue: null,
    currency: "USD",
    startDate: "2026-11-25",
    endDate: null,
  },
];
export const demoLines: CostLine[] = [
  {
    id: "00000000-0000-4000-8000-0000000000d1",
    wellId: DEMO_WELL_ID,
    reportId: null,
    source: "import",
    costDate: "2026-12-01",
    vendorId: demoVendors[0].id,
    contractId: demoContracts[0].id,
    bucket: "rig",
    sectionId: null,
    description: "Rig operating",
    rateItem: "day",
    quantity: 1,
    rate: 18000,
    amount: 18000,
    currency: "USD",
    status: "invoiced",
    ticketRef: "ATL-0412",
  },
  {
    id: "00000000-0000-4000-8000-0000000000d2",
    wellId: DEMO_WELL_ID,
    reportId: null,
    source: "manual",
    costDate: "2026-12-02",
    vendorId: demoVendors[1].id,
    contractId: null,
    bucket: "mud",
    sectionId: null,
    description: "Barite, 40 sx",
    rateItem: null,
    quantity: 40,
    rate: 60000,
    amount: 2400000,
    currency: "NGN",
    status: "committed",
    ticketRef: "",
  },
];
