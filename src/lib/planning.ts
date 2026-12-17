import type { SwotQuadrant, TicketStatus } from "@/lib/db/schema";

// Pure planning helpers (Gantt dates, burndown, velocity, SWOT). Dates are ISO "YYYY-MM-DD" strings, handled in UTC
// so a day never shifts with the server's time zone.

const DAY = 86_400_000;

export function dayNumber(iso: string): number {
  return Math.floor(Date.parse(`${iso}T00:00:00Z`) / DAY);
}

export function isoFromDay(day: number): string {
  return new Date(day * DAY).toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  return isoFromDay(dayNumber(iso) + days);
}

export function todayIso(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Inclusive number of days between two ISO dates. */
export function spanDays(start: string, end: string): number {
  return dayNumber(end) - dayNumber(start) + 1;
}

// --- Gantt ------------------------------------------------------------------

export type ScheduleSource = "ticket" | "sprint";

export type Schedule = { start: string; end: string; source: ScheduleSource };

/**
 * Where a ticket sits on the timeline: its own dates first (a lone start or due date makes a one-day bar), otherwise
 * the dates of its sprint. Null when nothing dates it.
 */
export function resolveSchedule(
  ticket: { startDate: string | null; dueDate: string | null },
  sprint?: { startDate: string | null; endDate: string | null } | null,
): Schedule | null {
  const start = ticket.startDate ?? ticket.dueDate;
  const end = ticket.dueDate ?? ticket.startDate;
  if (start && end) return start <= end ? { start, end, source: "ticket" } : { start: end, end: start, source: "ticket" };
  if (sprint?.startDate) {
    return { start: sprint.startDate, end: sprint.endDate ?? addDays(sprint.startDate, 13), source: "sprint" };
  }
  return null;
}

/** Visible window: everything dated, plus today, with some air on both sides and at least four weeks. */
export function timelineRange(dates: string[], today: string, minDays = 28): { start: string; end: string } {
  const days = [...dates, today].map(dayNumber);
  let start = Math.min(...days) - 3;
  let end = Math.max(...days) + 7;
  if (end - start + 1 < minDays) end = start + minDays - 1;
  // Start on a Monday so week columns line up (1970-01-01 was a Thursday).
  start -= (start + 3) % 7;
  return { start: isoFromDay(start), end: isoFromDay(end) };
}

// --- Burndown ---------------------------------------------------------------

export type BurndownPoint = { date: string; ideal: number; remaining: number | null };
export type Burndown = { unit: "points" | "tickets"; total: number; points: BurndownPoint[] };

/**
 * Remaining work per day of a sprint, against the ideal straight line. Counts story points when the sprint has
 * estimates, tickets otherwise. Days after `today` have no actual value yet.
 */
export function burndown(
  sprint: { startDate: string | null; endDate: string | null },
  items: { status: TicketStatus; estimate: number | null; completedAt: Date | null }[],
  today: string,
): Burndown | null {
  if (!sprint.startDate) return null;
  const end = sprint.endDate ?? addDays(sprint.startDate, 13);
  const counted = items.filter((t) => t.status !== "cancelled");
  const unit = counted.some((t) => (t.estimate ?? 0) > 0) ? "points" : "tickets";
  const weight = (t: { estimate: number | null }) => (unit === "points" ? (t.estimate ?? 0) : 1);
  const total = counted.reduce((acc, t) => acc + weight(t), 0);
  const length = Math.max(spanDays(sprint.startDate, end), 1);
  const done = counted
    .filter((t) => t.status === "done" && t.completedAt)
    .map((t) => ({ day: todayIso(t.completedAt!), weight: weight(t) }));

  const points: BurndownPoint[] = [];
  for (let i = 0; i < length; i++) {
    const date = addDays(sprint.startDate, i);
    const ideal = length === 1 ? 0 : total - (total * i) / (length - 1);
    const burnt = done.filter((d) => d.day <= date).reduce((acc, d) => acc + d.weight, 0);
    points.push({ date, ideal: Math.round(ideal * 10) / 10, remaining: date <= today ? total - burnt : null });
  }
  return { unit, total, points };
}

// --- Velocity & flow --------------------------------------------------------

export function average(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Days from creation to completion, for tickets finished recently. */
export function leadTimes(items: { createdAt: Date; completedAt: Date | null }[]): number[] {
  return items.filter((t) => t.completedAt).map((t) => Math.max(0, (t.completedAt!.getTime() - t.createdAt.getTime()) / DAY));
}

// --- SWOT -------------------------------------------------------------------

export const SWOT_QUADRANTS = ["strength", "weakness", "opportunity", "threat"] as const satisfies readonly SwotQuadrant[];

export const SWOT_META: Record<
  SwotQuadrant,
  { label: string; placeholder: string; hint: string; scope: "Internal" | "External" }
> = {
  strength: {
    label: "Strengths",
    placeholder: "Add a strength…",
    hint: "What we do well, what sets us apart",
    scope: "Internal",
  },
  weakness: {
    label: "Weaknesses",
    placeholder: "Add a weakness…",
    hint: "What holds us back, what to improve",
    scope: "Internal",
  },
  opportunity: {
    label: "Opportunities",
    placeholder: "Add an opportunity…",
    hint: "Trends and openings we can use",
    scope: "External",
  },
  threat: { label: "Threats", placeholder: "Add a threat…", hint: "Risks outside our control", scope: "External" },
};
