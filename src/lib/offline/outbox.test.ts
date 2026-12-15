import { describe, expect, it } from "vitest";
import { planSync, sendable, type OutboxEntry, type ReportEntry } from "./outbox";

const entry = (id: string, over: Partial<ReportEntry> = {}): ReportEntry => ({
  id,
  userId: "u1",
  wellId: "w1",
  wellName: "K-12",
  clientUpdatedAt: "2027-01-12T06:05:00Z",
  report: {} as ReportEntry["report"],
  state: "pending",
  errors: [],
  ...over,
});

describe("planSync", () => {
  it("removes saved reports and replays, and flags conflicts and rejections", () => {
    const sent = [entry("a"), entry("b"), entry("c"), entry("d"), entry("e")];
    const plan = planSync(sent, [
      { id: "a", status: "created" },
      { id: "b", status: "updated" },
      { id: "c", status: "stale" },
      { id: "d", status: "conflict" },
      { id: "e", status: "rejected", errors: ["Line 2 starts at 15:00"] },
    ]);
    expect(plan.remove).toEqual(["a", "b", "c"]);
    expect(plan.flag.map((e) => [e.id, e.state, e.errors.length])).toEqual([
      ["d", "conflict", 1],
      ["e", "rejected", 1],
    ]);
  });

  it("keeps an entry pending when its result is missing or doesn't match", () => {
    const plan = planSync([entry("a"), entry("b")], [{ id: "x", status: "created" }]);
    expect(plan).toEqual({ remove: [], flag: [] });
  });

  it("accepts a result without an id (a report too malformed to read)", () => {
    const plan = planSync([entry("a")], [{ id: null, status: "rejected", errors: ["bad"] }]);
    expect(plan.flag[0].state).toBe("rejected");
  });
});

describe("sendable", () => {
  it("sends only this user's pending entries, oldest first", () => {
    const entries = [
      entry("new", { clientUpdatedAt: "2027-01-13T06:00:00Z" }),
      entry("old", { clientUpdatedAt: "2027-01-12T06:00:00Z" }),
      entry("other-user", { userId: "u2" }),
      entry("flagged", { state: "rejected" }),
    ];
    expect(sendable(entries, "u1").map((e) => e.id)).toEqual(["old", "new"]);
  });
});

describe("tallies in the outbox", () => {
  it("names a tally in its conflict message, and treats entries with no kind as reports", async () => {
    const { isReport, isTally } = await import("./outbox");
    const { report, ...base } = entry("t");
    void report;
    const tally: OutboxEntry = { ...base, kind: "tally", tally: {} as never };
    const plan = planSync([tally], [{ id: "t", status: "conflict" }]);
    expect(plan.flag[0].errors).toEqual(["Someone saved a newer version of this tally, so this edit was not applied."]);
    expect([isTally(tally), isReport(entry("r"))]).toEqual([true, true]);
  });
});
