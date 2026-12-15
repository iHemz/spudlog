import { describe, expect, it } from "vitest";
import type { Contract } from "./contracts";
import { alreadyRecorded, parseStatementCsv, STATEMENT_CSV_TEMPLATE } from "./statementImport";

const rig: Contract = {
  id: "c1",
  vendorId: "v1",
  wellId: "w1",
  bucket: "rig",
  description: "",
  dayRate: 18000,
  standbyRate: 15000,
  unitRates: { "rig move": 120000 },
  contractValue: null,
  currency: "USD",
  startDate: "2026-11-25",
  endDate: null,
};

describe("parseStatementCsv", () => {
  it("reads the template against a contract, taking bucket and currency from it", () => {
    const { lines, errors } = parseStatementCsv(STATEMENT_CSV_TEMPLATE, { contract: rig, bucket: null, currency: "NGN" });
    expect(errors).toEqual([]);
    expect(lines.map((l) => [l.costDate, l.ticketRef, l.rateItem, l.quantity, l.rate, l.amount, l.bucket, l.currency])).toEqual([
      ["2026-12-01", "ATL-0412", "day", 1, 18000, 18000, "rig", "USD"],
      ["2026-12-02", "ATL-0413", "standby", 0.5, 15000, 7500, "rig", "USD"],
      ["2026-12-03", "ATL-0414", "rig move", 1, 120000, 120000, "rig", "USD"],
    ]);
  });

  it("matches a charge to the contract rate it equals when no item is named", () => {
    const { lines } = parseStatementCsv("Date\tQty\tUnit rate\n01/12/2026\t1\t15,000", { contract: rig, bucket: null, currency: "NGN" });
    expect(lines[0]).toMatchObject({ costDate: "2026-12-01", rateItem: "standby", amount: 15000 });
  });

  it("takes a total alone as one unit, with no contract, in the bucket chosen", () => {
    const { lines, errors } = parseStatementCsv("date,description,amount\n2026-12-05,Barite (40 sx),\"₦2,400,000\"", {
      contract: null,
      bucket: "mud",
      currency: "NGN",
    });
    expect(errors).toEqual([]);
    expect(lines[0]).toMatchObject({ quantity: 1, rate: 2400000, amount: 2400000, bucket: "mud", rateItem: null, currency: "NGN" });
  });

  it("names each bad row and keeps the good ones", () => {
    const text = [
      "date,item,quantity,rate,amount",
      "2026-12-31,day,1,18000,18000",
      "yesterday,day,1,18000,",
      "2026-11-01,day,1,18000,",
      "2026-12-02,crane,1,500,",
      "2026-12-02,day,2,18000,18000",
      "2026-12-02,day,,,",
      "2026-12-02,day,0,18000,",
    ].join("\n");
    const { lines, errors } = parseStatementCsv(text, { contract: rig, bucket: null, currency: "NGN" });
    expect(lines.map((l) => l.row)).toEqual([2]);
    expect(errors).toEqual([
      'Row 3: "yesterday" isn\'t a date (use 2026-12-14 or 14/12/2026).',
      "Row 4: the contract doesn't cover 2026-11-01.",
      'Row 5: the contract has no "crane" rate.',
      "Row 6: the amount 18000 isn't quantity × rate (2 × 18000 = 36000).",
      "Row 7: enter the rate or the amount.",
      "Row 8: the quantity must be more than 0.",
    ]);
  });

  it("needs a bucket when there's no contract, and the right columns", () => {
    expect(parseStatementCsv("date,amount\n2026-12-01,10", { contract: null, bucket: null, currency: "NGN" }).errors).toEqual([
      "Row 2: choose a cost bucket for these charges.",
    ]);
    expect(parseStatementCsv("ticket,description\nA,B", { contract: null, bucket: "mud", currency: "NGN" }).errors).toEqual([
      "The header needs a date column and an amount or rate column.",
    ]);
  });

  it("spots tickets already recorded, ignoring case and blanks", () => {
    const { lines } = parseStatementCsv(STATEMENT_CSV_TEMPLATE, { contract: rig, bucket: null, currency: "NGN" });
    expect([...alreadyRecorded(lines, ["atl-0413", ""])]).toEqual([3]);
  });
});
