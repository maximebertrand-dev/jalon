import { describe, expect, it } from "vitest";
import { parseTicketRef, sortOrderBetween, sprintProgress, suggestProjectKey, ticketRef } from "./tickets";

describe("ticket references", () => {
  it("formats and parses keys", () => {
    expect(ticketRef("WEB", 42)).toBe("WEB-42");
    expect(parseTicketRef("web-42")).toEqual({ key: "WEB", number: 42 });
    expect(parseTicketRef(" API2-7 ")).toEqual({ key: "API2", number: 7 });
  });

  it.each(["WEB", "42", "W-1", "TOOLONGKEY-1", "WEB-", "WEB-x"])("rejects %s", (ref) => {
    expect(parseTicketRef(ref)).toBeNull();
  });
});

describe("suggestProjectKey", () => {
  it.each([
    ["Website redesign", "WR"],
    ["Mobile", "MOB"],
    ["Platform API v2", "PAV"],
    ["Équipe données", "ED"],
    ["2026 roadmap", "P2R"],
  ])("%s → %s", (name, key) => {
    expect(suggestProjectKey(name)).toBe(key);
  });
});

describe("sortOrderBetween", () => {
  it("handles empty columns and edges", () => {
    expect(sortOrderBetween(null, null)).toBe(1000);
    expect(sortOrderBetween(null, 500)).toBe(-500);
    expect(sortOrderBetween(2000, null)).toBe(3000);
  });

  it("places a card strictly between its neighbours", () => {
    const v = sortOrderBetween(1000, 1001);
    expect(v).toBeGreaterThan(1000);
    expect(v).toBeLessThan(1001);
  });
});

describe("sprintProgress", () => {
  it("weights by points and ignores cancelled tickets", () => {
    const p = sprintProgress([
      { status: "done", estimate: 3 },
      { status: "in_progress", estimate: 5 },
      { status: "cancelled", estimate: 8 },
      { status: "todo", estimate: null },
    ]);
    expect(p).toMatchObject({ total: 3, done: 1, points: 8, pointsDone: 3 });
    expect(p.percent).toBeCloseTo(37.5);
  });

  it("falls back to ticket counts without estimates", () => {
    expect(
      sprintProgress([
        { status: "done", estimate: null },
        { status: "todo", estimate: null },
      ]).percent,
    ).toBe(50);
  });

  it("is empty-safe", () => {
    expect(sprintProgress([]).percent).toBe(0);
  });
});
