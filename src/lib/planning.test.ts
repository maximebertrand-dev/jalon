import { describe, expect, it } from "vitest";
import { addDays, burndown, leadTimes, median, resolveSchedule, spanDays, timelineRange } from "./planning";

describe("dates", () => {
  it("adds days across months and years", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(spanDays("2026-12-01", "2026-12-01")).toBe(1);
  });
});

describe("resolveSchedule", () => {
  const sprint = { startDate: "2026-12-01", endDate: "2026-12-14" };

  it("prefers the ticket's own dates", () => {
    expect(resolveSchedule({ startDate: "2026-12-03", dueDate: "2026-12-05" }, sprint)).toEqual({
      start: "2026-12-03",
      end: "2026-12-05",
      source: "ticket",
    });
  });

  it("turns a lone date into a one-day bar and fixes inverted dates", () => {
    expect(resolveSchedule({ startDate: null, dueDate: "2026-12-05" })).toMatchObject({ start: "2026-12-05", end: "2026-12-05" });
    expect(resolveSchedule({ startDate: "2026-12-09", dueDate: "2026-12-02" })).toMatchObject({
      start: "2026-12-02",
      end: "2026-12-09",
    });
  });

  it("falls back to the sprint, then to nothing", () => {
    expect(resolveSchedule({ startDate: null, dueDate: null }, sprint)).toEqual({
      ...{ start: "2026-12-01", end: "2026-12-14" },
      source: "sprint",
    });
    expect(resolveSchedule({ startDate: null, dueDate: null }, { startDate: "2026-12-01", endDate: null })?.end).toBe(
      "2026-12-14",
    );
    expect(resolveSchedule({ startDate: null, dueDate: null }, { startDate: null, endDate: null })).toBeNull();
  });
});

describe("timelineRange", () => {
  it("starts on a Monday and spans at least four weeks", () => {
    const range = timelineRange(["2026-12-16"], "2026-12-17");
    expect(new Date(`${range.start}T00:00:00Z`).getUTCDay()).toBe(1);
    expect(spanDays(range.start, range.end)).toBeGreaterThanOrEqual(28);
    expect(range.start <= "2026-12-13").toBe(true);
  });
});

describe("burndown", () => {
  const sprint = { startDate: "2026-12-01", endDate: "2026-12-05" };
  const at = (iso: string) => new Date(`${iso}T15:00:00Z`);

  it("burns story points on the day tickets are completed", () => {
    const result = burndown(
      sprint,
      [
        { status: "done", estimate: 3, completedAt: at("2026-12-02") },
        { status: "done", estimate: 2, completedAt: at("2026-12-03") },
        { status: "in_progress", estimate: 5, completedAt: null },
        { status: "cancelled", estimate: 8, completedAt: null },
      ],
      "2026-12-03",
    )!;
    expect(result.unit).toBe("points");
    expect(result.total).toBe(10);
    expect(result.points.map((p) => p.remaining)).toEqual([10, 7, 5, null, null]);
    expect(result.points.map((p) => p.ideal)).toEqual([10, 7.5, 5, 2.5, 0]);
  });

  it("counts tickets when nothing is estimated, and needs a start date", () => {
    const result = burndown(sprint, [{ status: "todo", estimate: null, completedAt: null }], "2026-12-10")!;
    expect(result).toMatchObject({ unit: "tickets", total: 1 });
    expect(burndown({ startDate: null, endDate: null }, [], "2026-12-10")).toBeNull();
  });
});

describe("flow metrics", () => {
  it("computes lead times and their median", () => {
    const created = new Date("2026-12-01T00:00:00Z");
    const times = leadTimes([
      { createdAt: created, completedAt: new Date("2026-12-03T00:00:00Z") },
      { createdAt: created, completedAt: new Date("2026-12-05T00:00:00Z") },
      { createdAt: created, completedAt: null },
    ]);
    expect(times).toEqual([2, 4]);
    expect(median(times)).toBe(3);
    expect(median([])).toBeNull();
  });
});
