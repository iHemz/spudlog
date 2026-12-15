/**
 * Cost data for the demo well: an AFE, invented vendors and contracts, and
 * cost lines. The first week is charged from vendors' tickets, the rest is
 * filled from the DDRs, so the demo shows both, plus one ticket the DDR
 * doesn't support. Used by the public /demo/costs page and `pnpm db:seed`.
 * Pure and deterministic: fixed ids, no clock.
 */
import { demoWell } from "../drilling/demoWell";
import type { AfeLine } from "./afe";
import type { Contract, Vendor } from "./contracts";
import type { CostLine } from "./costLines";
import { chargeDay, planFill, reportNptHours } from "./fillFromDdrs";

const id = (n: number) => `00000000-0000-4000-9000-${String(n).padStart(12, "0")}`;

export const DEMO_FX_RATE = 1500;
export const DEMO_WARN_PCT = 90;

export interface DemoCosts {
  afe: AfeLine[];
  vendors: Vendor[];
  contracts: Contract[];
  lines: CostLine[];
}

export function demoCosts(): DemoCosts {
  const w = demoWell();
  const wellId = w.well.id;
  const [s17, s12, s8, s6] = w.sections.map((s) => s.id);

  const vendors: Vendor[] = [
    { id: id(1), name: "Atlas Rig Services", serviceType: "Rig" },
    { id: id(2), name: "Northstar Directional", serviceType: "Directional drilling" },
    { id: id(3), name: "Coral Mud Systems", serviceType: "Mud" },
    { id: id(4), name: "Benfield Cementing", serviceType: "Cementing" },
    { id: id(5), name: "Delta Tubulars", serviceType: "Casing" },
    { id: id(6), name: "Riverline Haulage", serviceType: "Logistics" },
  ];
  const contract = (n: number, vendor: number, c: Partial<Contract>): Contract => ({
    id: id(100 + n),
    vendorId: id(vendor),
    wellId,
    bucket: "other",
    description: "",
    dayRate: null,
    standbyRate: null,
    unitRates: {},
    contractValue: null,
    currency: "NGN",
    startDate: null,
    endDate: null,
    ...c,
  });
  const contracts: Contract[] = [
    contract(1, 1, { bucket: "rig", description: "Rig 12, land rig", dayRate: 18_000, standbyRate: 15_000, unitRates: { "rig move": 120_000 }, currency: "USD", startDate: "2026-11-28" }),
    contract(2, 2, { bucket: "drilling_services", description: "Directional drilling, 12-1/4\" and below", dayRate: 9_500, standbyRate: 4_000, currency: "USD", startDate: "2026-12-05" }),
    contract(3, 3, { bucket: "mud", description: "Mud engineering and chemicals", unitRates: { "per section": 1 }, contractValue: 250_000_000 }),
    contract(4, 4, { bucket: "cement", description: "Cementing services", unitRates: { "per job": 1 }, contractValue: 120_000_000 }),
  ];

  const afe: AfeLine[] = [
    { bucket: "rig", sectionId: null, budgetAmount: 600_000, currency: "USD" },
    { bucket: "drilling_services", sectionId: null, budgetAmount: 220_000, currency: "USD" },
    { bucket: "mud", sectionId: s17, budgetAmount: 40_000_000, currency: "NGN" },
    { bucket: "mud", sectionId: s12, budgetAmount: 110_000_000, currency: "NGN" },
    { bucket: "mud", sectionId: s8, budgetAmount: 80_000_000, currency: "NGN" },
    { bucket: "mud", sectionId: s6, budgetAmount: 20_000_000, currency: "NGN" },
    { bucket: "cement", sectionId: null, budgetAmount: 120_000_000, currency: "NGN" },
    { bucket: "casing_tubulars", sectionId: null, budgetAmount: 900_000_000, currency: "NGN" },
    { bucket: "logistics", sectionId: null, budgetAmount: 60_000_000, currency: "NGN" },
    { bucket: "security_community", sectionId: null, budgetAmount: 45_000_000, currency: "NGN" },
    { bucket: "contingency", sectionId: null, budgetAmount: 150_000_000, currency: "NGN" },
  ];

  let n = 1000;
  const line = (c: Partial<CostLine>): CostLine => ({
    id: id(n++),
    wellId,
    reportId: null,
    source: "manual",
    costDate: "2026-12-01",
    vendorId: null,
    contractId: null,
    bucket: "other",
    sectionId: null,
    description: "",
    rateItem: null,
    quantity: 1,
    rate: 0,
    amount: 0,
    currency: "NGN",
    status: "committed",
    ticketRef: "",
    ...c,
    ...(c.amount === undefined ? { amount: Math.round((c.quantity ?? 1) * (c.rate ?? 0) * 100) / 100 } : {}),
  });

  const lines: CostLine[] = [
    line({ costDate: "2026-11-30", vendorId: id(1), contractId: id(101), bucket: "rig", rateItem: "rig move", rate: 120_000, currency: "USD", status: "paid", ticketRef: "ATL-0401", description: "Rig move to Demo-7", source: "import" }),
  ];

  // First week: the rig's tickets, from its statement. They match the DDR,
  // except 4 Dec, billed as a full day though 4 h was the rig's own BOP failure.
  const rig = contracts[0];
  w.reports.slice(0, 7).forEach((r, i) => {
    const npt = reportNptHours(r.id, w.activities, w.nptEvents);
    const charged = chargeDay(r, rig, "Atlas Rig Services", npt, w.nptEvents).lines;
    const billed = r.reportDate === "2026-12-04" ? [{ ...charged[0], quantity: 1, description: "Operating 24 h" }] : charged;
    for (const c of billed) {
      lines.push(
        line({
          costDate: c.costDate,
          vendorId: rig.vendorId,
          contractId: rig.id,
          bucket: "rig",
          sectionId: c.sectionId,
          description: c.description,
          rateItem: c.rateItem,
          quantity: c.quantity,
          rate: c.rate,
          currency: "USD",
          status: i < 3 ? "paid" : "invoiced",
          ticketRef: `ATL-${String(412 + i).padStart(4, "0")}`,
          source: "import",
        }),
      );
    }
  });

  // The rest: filled from the DDRs, still committed.
  const fill = planFill({ reports: w.reports, activities: w.activities, events: w.nptEvents, contracts, vendors, existing: lines });
  for (const day of fill.days) {
    for (const c of day.lines) lines.push(line({ ...c, status: "committed", source: "ddr" }));
  }

  lines.push(
    line({ costDate: "2026-12-02", vendorId: id(3), contractId: id(103), bucket: "mud", sectionId: s17, rateItem: "per section", quantity: 38_400_000, rate: 1, status: "paid", ticketRef: "CMS-118", description: "Spud mud, 17-1/2\" section", source: "import" }),
    line({ costDate: "2026-12-10", vendorId: id(3), contractId: id(103), bucket: "mud", sectionId: s12, rateItem: "per section", quantity: 96_750_000, rate: 1, status: "invoiced", ticketRef: "CMS-131", description: "KCl polymer mud, 12-1/4\" section", source: "import" }),
    line({ costDate: "2026-12-04", vendorId: id(4), contractId: id(104), bucket: "cement", sectionId: s17, rateItem: "per job", quantity: 41_500_000, rate: 1, status: "paid", ticketRef: "BFC-022", description: "13-3/8\" casing cement job", source: "import" }),
    line({ costDate: "2026-12-11", vendorId: id(4), contractId: id(104), bucket: "cement", sectionId: s12, rateItem: "per job", quantity: 70_200_000, rate: 1, status: "invoiced", ticketRef: "BFC-029", description: "9-5/8\" casing cement job", source: "import" }),
    line({ costDate: "2026-11-25", vendorId: id(5), bucket: "casing_tubulars", description: "13-3/8\" and 9-5/8\" casing, 6,200 ft", rate: 412_000_000, status: "paid", ticketRef: "DT-PO-77" }),
    line({ costDate: "2026-12-09", vendorId: id(5), bucket: "casing_tubulars", description: "7\" and 4-1/2\" casing, 9,600 ft", rate: 386_000_000, status: "committed", ticketRef: "DT-PO-81" }),
    line({ costDate: "2026-12-06", vendorId: id(6), bucket: "logistics", description: "Trucking, rig move and casing", rate: 41_800_000, status: "paid", ticketRef: "RLH-310" }),
    line({ costDate: "2026-12-09", vendorId: id(6), bucket: "logistics", description: "Barite haulage, two extra trips after the delay", rate: 22_600_000, status: "invoiced", ticketRef: "RLH-322" }),
    line({ costDate: "2026-12-01", bucket: "security_community", description: "Site security, December", rate: 14_000_000, status: "paid" }),
    line({ costDate: "2026-12-03", bucket: "security_community", description: "Community liaison and MoU payment", rate: 25_000_000, status: "invoiced" }),
  );

  return { afe, vendors, contracts, lines };
}
