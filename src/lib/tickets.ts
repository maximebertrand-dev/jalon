import type { TicketPriority, TicketStatus, TicketType } from "@/lib/db/schema";

export const TICKET_STATUSES = [
  "backlog",
  "todo",
  "in_progress",
  "in_review",
  "done",
  "cancelled",
] as const satisfies readonly TicketStatus[];
export const TICKET_PRIORITIES = ["urgent", "high", "medium", "low", "none"] as const satisfies readonly TicketPriority[];
export const TICKET_TYPES = ["task", "bug", "story", "incident"] as const satisfies readonly TicketType[];

/** Columns shown on the board, in order. */
export const BOARD_COLUMNS: TicketStatus[] = ["todo", "in_progress", "in_review", "done"];
export const OPEN_STATUSES: TicketStatus[] = ["backlog", "todo", "in_progress", "in_review"];
export const CLOSED_STATUSES: TicketStatus[] = ["done", "cancelled"];

export const STATUS_META: Record<TicketStatus, { label: string; color: string }> = {
  backlog: { label: "Backlog", color: "#94a3b8" },
  todo: { label: "To do", color: "#64748b" },
  in_progress: { label: "In progress", color: "#f59e0b" },
  in_review: { label: "In review", color: "#8b5cf6" },
  done: { label: "Done", color: "#22c55e" },
  cancelled: { label: "Cancelled", color: "#a1a1aa" },
};

export const PRIORITY_META: Record<TicketPriority, { label: string; rank: number }> = {
  urgent: { label: "Urgent", rank: 0 },
  high: { label: "High", rank: 1 },
  medium: { label: "Medium", rank: 2 },
  low: { label: "Low", rank: 3 },
  none: { label: "No priority", rank: 4 },
};

export const TYPE_META: Record<TicketType, { label: string }> = {
  task: { label: "Task" },
  bug: { label: "Bug" },
  story: { label: "Story" },
  incident: { label: "Incident" },
};

export function ticketRef(projectKey: string, number: number) {
  return `${projectKey}-${number}`;
}

/** Parses "WEB-42" (case-insensitive) into its parts. */
export function parseTicketRef(ref: string): { key: string; number: number } | null {
  const match = /^([A-Za-z][A-Za-z0-9]{1,5})-(\d{1,9})$/.exec(ref.trim());
  return match ? { key: match[1].toUpperCase(), number: Number(match[2]) } : null;
}

/** Suggests a project key from its name: "Website redesign" → "WR", "Mobile" → "MOB". */
export function suggestProjectKey(name: string): string {
  const words = name
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "";
  const key =
    words.length === 1
      ? words[0].slice(0, 3)
      : words
          .map((w) => w[0])
          .join("")
          .slice(0, 4);
  return /^[A-Z]/.test(key) ? key.replace(/[^A-Z0-9]/g, "") : `P${key}`.slice(0, 4);
}

/**
 * Fractional index between two neighbours on the board, so moving a card
 * only rewrites that card's sort order.
 */
export function sortOrderBetween(before: number | null, after: number | null): number {
  if (before === null && after === null) return 1000;
  if (before === null) return after! - 1000;
  if (after === null) return before + 1000;
  return (before + after) / 2;
}

export type SprintProgress = { total: number; done: number; points: number; pointsDone: number; percent: number };

export function sprintProgress(items: { status: TicketStatus; estimate: number | null }[]): SprintProgress {
  const counted = items.filter((t) => t.status !== "cancelled");
  const done = counted.filter((t) => t.status === "done");
  const points = counted.reduce((acc, t) => acc + (t.estimate ?? 0), 0);
  const pointsDone = done.reduce((acc, t) => acc + (t.estimate ?? 0), 0);
  const percent = points > 0 ? (pointsDone / points) * 100 : counted.length ? (done.length / counted.length) * 100 : 0;
  return { total: counted.length, done: done.length, points, pointsDone, percent };
}
