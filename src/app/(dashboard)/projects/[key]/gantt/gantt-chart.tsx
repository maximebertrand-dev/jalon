"use client";

import { AlertTriangle, CalendarPlus, Crosshair, Diamond } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent } from "react";
import { toast } from "sonner";
import { moveMilestoneAction } from "@/actions/planning";
import { scheduleTicketAction } from "@/actions/tickets";
import { StatusIcon, TicketKey } from "@/components/tickets";
import { Button } from "@/components/ui/button";
import type { SprintStatus, TicketStatus } from "@/lib/db/schema";
import { addDays, dayNumber, isoFromDay, spanDays, type ScheduleSource } from "@/lib/planning";
import { STATUS_META } from "@/lib/tickets";
import { cn } from "@/lib/utils";

export type GanttTicket = {
  id: string;
  number: number;
  title: string;
  status: TicketStatus;
  assigneeName: string | null;
  start: string;
  end: string;
  source: ScheduleSource;
};

export type GanttGroup = {
  id: string;
  name: string;
  /** Milestone date; null for the "no milestone" group. */
  date: string | null;
  done: number;
  total: number;
  tickets: GanttTicket[];
};

export type GanttSprint = { id: string; name: string; status: SprintStatus; start: string; end: string };

const ZOOMS = {
  week: { label: "Weeks", day: 32 },
  month: { label: "Months", day: 14 },
  quarter: { label: "Quarters", day: 5 },
} as const;
type Zoom = keyof typeof ZOOMS;

const ROW = 36;
const fmt = (iso: string, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en", { ...opts, timeZone: "UTC" });
const fmtRange = (a: string, b: string) => (a === b ? fmt(a) : `${fmt(a)} – ${fmt(b)}`);

type Drag = {
  kind: "move" | "start" | "end" | "milestone";
  id: string;
  originX: number;
  start: string;
  end: string;
  moved: boolean;
};

type Tip = { x: number; y: number; lines: string[] };

export function GanttChart({
  projectId,
  projectKey,
  groups,
  sprints,
  range,
  today,
}: {
  projectId: string;
  projectKey: string;
  groups: GanttGroup[];
  sprints: GanttSprint[];
  range: { start: string; end: string };
  today: string;
}) {
  const router = useRouter();
  const [zoom, setZoom] = useState<Zoom>("month");
  const [overrides, setOverrides] = useState<Record<string, { start: string; end: string }>>({});
  const [drag, setDrag] = useState<Drag | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const [, startTransition] = useTransition();
  const scroller = useRef<HTMLDivElement>(null);
  const keyTimer = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  // Fresh server data replaces optimistic positions.
  const [seen, setSeen] = useState(groups);
  if (seen !== groups) {
    setSeen(groups);
    setOverrides({});
  }

  const dayW = ZOOMS[zoom].day;
  const origin = dayNumber(range.start);
  const days = spanDays(range.start, range.end);
  const width = days * dayW;
  const x = (iso: string) => (dayNumber(iso) - origin) * dayW;

  const scrollToToday = () => {
    const el = scroller.current;
    if (el) el.scrollTo({ left: Math.max(0, x(today) - el.clientWidth / 3), behavior: "smooth" });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(scrollToToday, [zoom]);

  const months = useMemo(() => {
    const out: { label: string; left: number; width: number }[] = [];
    for (let d = 0; d < days; d++) {
      const iso = isoFromDay(origin + d);
      const label = fmt(iso, { month: "long", year: "numeric" });
      const last = out.at(-1);
      if (last && last.label === label) last.width += dayW;
      else out.push({ label, left: d * dayW, width: dayW });
    }
    return out;
  }, [days, origin, dayW]);

  const ticks = useMemo(() => {
    const out: { left: number; label: string; weekend: boolean; monday: boolean }[] = [];
    for (let d = 0; d < days; d++) {
      const date = new Date((origin + d) * 86_400_000);
      const dow = date.getUTCDay();
      out.push({ left: d * dayW, label: String(date.getUTCDate()), weekend: dow === 0 || dow === 6, monday: dow === 1 });
    }
    return out;
  }, [days, origin, dayW]);

  const position = (t: GanttTicket) => overrides[t.id] ?? { start: t.start, end: t.end };
  const preview = (id: string, start: string, end: string) => setOverrides((o) => ({ ...o, [id]: { start, end } }));

  const commitTicket = (t: GanttTicket, start: string, end: string) => {
    if (start === t.start && end === t.end && t.source === "ticket") return;
    preview(t.id, start, end);
    startTransition(async () => {
      const result = await scheduleTicketAction(t.id, start, end);
      if (result.error) {
        toast.error(result.error);
        setOverrides(({ [t.id]: _, ...rest }) => rest);
      } else {
        toast.success(`${projectKey}-${t.number} · ${fmtRange(start, end)}`);
        router.refresh();
      }
    });
  };

  const commitMilestone = (g: GanttGroup, date: string) => {
    if (!g.date || date === g.date) return;
    preview(g.id, date, date);
    startTransition(async () => {
      const result = await moveMilestoneAction(projectId, g.id, date);
      if (result.error) {
        toast.error(result.error);
        setOverrides(({ [g.id]: _, ...rest }) => rest);
      } else router.refresh();
    });
  };

  // --- Pointer drag (move, resize, milestone) --------------------------------

  const begin = (e: PointerEvent, kind: Drag["kind"], id: string, start: string, end: string) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ kind, id, originX: e.clientX, start, end, moved: false });
  };

  const onMove = (e: PointerEvent) => {
    if (!drag) return;
    const delta = Math.round((e.clientX - drag.originX) / dayW);
    if (!drag.moved && Math.abs(e.clientX - drag.originX) < 4) return;
    let { start, end } = drag;
    if (drag.kind === "move" || drag.kind === "milestone") {
      start = addDays(drag.start, delta);
      end = addDays(drag.end, delta);
    } else if (drag.kind === "start") {
      start = addDays(drag.start, delta);
      if (start > end) start = end;
    } else {
      end = addDays(drag.end, delta);
      if (end < start) end = start;
    }
    if (!drag.moved) setDrag({ ...drag, moved: true });
    preview(drag.id, start, end);
    setTip({ x: e.clientX, y: e.clientY, lines: [drag.kind === "milestone" ? fmt(start) : fmtRange(start, end)] });
  };

  const end = (e: PointerEvent, onClick: () => void, onCommit: (start: string, end: string) => void) => {
    if (!drag) return;
    const current = overrides[drag.id];
    setDrag(null);
    setTip(null);
    if (!drag.moved) return onClick();
    if (current) onCommit(current.start, current.end);
    e.stopPropagation();
  };

  // --- Keyboard: ←/→ move one day, Shift+←/→ change the end, Enter opens ----

  const onBarKey = (e: KeyboardEvent, t: GanttTicket) => {
    if (e.key === "Enter") return router.push(`/projects/${projectKey}/tickets/${t.number}`);
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const step = e.key === "ArrowLeft" ? -1 : 1;
    const { start, end } = position(t);
    const next = e.shiftKey
      ? { start, end: addDays(end, step) < start ? start : addDays(end, step) }
      : { start: addDays(start, step), end: addDays(end, step) };
    preview(t.id, next.start, next.end);
    clearTimeout(keyTimer.current[t.id]);
    keyTimer.current[t.id] = setTimeout(() => commitTicket(t, next.start, next.end), 700);
  };

  const showTip = (e: { clientX: number; clientY: number }, lines: string[]) => {
    if (!drag) setTip({ x: e.clientX, y: e.clientY, lines });
  };

  const rows = groups.flatMap((g) => [
    { kind: "group" as const, group: g },
    ...g.tickets.map((t) => ({ kind: "ticket" as const, group: g, ticket: t })),
  ]);
  const height = ROW * (rows.length + 1);
  const milestones = groups.filter((g) => g.date);

  return (
    <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 border-b px-4 py-2.5">
        <div className="bg-muted inline-flex rounded-lg p-0.5" role="group" aria-label="Zoom">
          {(Object.keys(ZOOMS) as Zoom[]).map((z) => (
            <button
              key={z}
              type="button"
              aria-pressed={zoom === z}
              onClick={() => setZoom(z)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition",
                zoom === z ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {ZOOMS[z].label}
            </button>
          ))}
        </div>
        <Button variant="ghost" size="sm" onClick={scrollToToday}>
          <Crosshair /> Today
        </Button>
        <ul className="text-muted-foreground ml-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" aria-label="Legend">
          {(["todo", "in_progress", "in_review", "done"] as const).map((s) => (
            <li key={s} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm" style={{ background: STATUS_META[s].color }} />
              {STATUS_META[s].label}
            </li>
          ))}
          <li className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-sm bg-[repeating-linear-gradient(135deg,var(--color-muted-foreground)_0_2px,transparent_2px_5px)] opacity-60" />
            Sprint dates
          </li>
          <li className="inline-flex items-center gap-1.5">
            <Diamond className="fill-foreground size-3" /> Milestone
          </li>
        </ul>
      </div>

      <div className="flex">
        {/* Row labels (also the text alternative of the chart) */}
        <div className="w-44 shrink-0 border-r sm:w-72">
          <div
            className="text-muted-foreground flex items-end border-b px-3 pb-1.5 text-xs font-medium"
            style={{ height: ROW * 1.5 }}
          >
            Work
          </div>
          <div className="text-muted-foreground flex items-center border-b px-3 text-xs" style={{ height: ROW }}>
            Sprints
          </div>
          {rows.map((r) =>
            r.kind === "group" ? (
              <div
                key={`g-${r.group.id}`}
                className="bg-muted/40 flex items-center gap-2 border-b px-3 text-sm font-medium"
                style={{ height: ROW }}
              >
                {r.group.date ? <Diamond className="fill-foreground size-3 shrink-0" /> : null}
                <span className="truncate">{r.group.name}</span>
                {r.group.date && (
                  <span className="text-muted-foreground ml-auto shrink-0 text-xs tabular-nums">{fmt(r.group.date)}</span>
                )}
                {!r.group.date && (
                  <span className="text-muted-foreground ml-auto shrink-0 text-xs tabular-nums">{r.group.tickets.length}</span>
                )}
              </div>
            ) : (
              <Link
                key={r.ticket.id}
                href={`/projects/${projectKey}/tickets/${r.ticket.number}`}
                className="hover:bg-muted/40 flex items-center gap-2 border-b px-3 text-sm"
                style={{ height: ROW }}
              >
                <StatusIcon status={r.ticket.status} />
                <TicketKey value={`${projectKey}-${r.ticket.number}`} className="hidden shrink-0 text-xs sm:inline" />
                <span className="min-w-0 flex-1 truncate">{r.ticket.title}</span>
                <span className="text-muted-foreground hidden shrink-0 text-xs tabular-nums sm:inline">
                  {fmtRange(position(r.ticket).start, position(r.ticket).end)}
                </span>
              </Link>
            ),
          )}
        </div>

        {/* Timeline */}
        <div ref={scroller} className="relative min-w-0 flex-1 overflow-x-auto" onPointerMove={onMove}>
          <div className="relative" style={{ width, height: height + ROW * 0.5 }}>
            {/* Header: months + days */}
            <div className="bg-card sticky top-0 z-20 border-b" style={{ height: ROW * 1.5 }}>
              {months.map((m) => (
                <div
                  key={m.label}
                  className="text-muted-foreground absolute top-0 truncate border-l px-2 pt-1 text-xs font-medium"
                  style={{ left: m.left, width: m.width }}
                >
                  {m.label}
                </div>
              ))}
              {ticks.map(
                (t) =>
                  (dayW >= 24 || (t.monday && dayW * 7 >= 28)) && (
                    <div
                      key={t.left}
                      className={cn(
                        "text-muted-foreground absolute bottom-1 text-center text-[10px] tabular-nums",
                        t.weekend && "opacity-50",
                      )}
                      style={{ left: t.left, width: dayW >= 24 ? dayW : dayW * 7 }}
                    >
                      {dayW >= 24 ? t.label : fmt(isoFromDay(origin + t.left / dayW))}
                    </div>
                  ),
              )}
            </div>

            {/* Background: weekends, week separators */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0" style={{ top: ROW * 1.5 }} aria-hidden>
              {ticks.map((t) =>
                t.weekend && dayW >= 14 ? (
                  <div key={t.left} className="bg-muted/60 absolute inset-y-0" style={{ left: t.left, width: dayW }} />
                ) : t.monday ? (
                  <div key={t.left} className="bg-border absolute inset-y-0 w-px" style={{ left: t.left }} />
                ) : null,
              )}
            </div>

            {/* Sprints lane */}
            <div className="absolute inset-x-0 border-b" style={{ top: ROW * 1.5, height: ROW }}>
              {sprints.map((s) => (
                <div
                  key={s.id}
                  className={cn(
                    "absolute top-2 flex h-5 items-center truncate rounded-md px-2 text-[11px] font-medium",
                    s.status === "active" ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground",
                  )}
                  style={{ left: x(s.start) + 1, width: Math.max(spanDays(s.start, s.end) * dayW - 2, 6) }}
                  onPointerEnter={(e) =>
                    showTip(e, [s.name, fmtRange(s.start, s.end), s.status === "active" ? "Active sprint" : ""])
                  }
                  onPointerLeave={() => setTip(null)}
                >
                  {s.name}
                </div>
              ))}
            </div>

            {/* Rows */}
            {rows.map((r, i) => {
              const top = ROW * (2.5 + i);
              if (r.kind === "group") {
                const date = r.group.date ? (overrides[r.group.id]?.start ?? r.group.date) : null;
                return (
                  <div key={`g-${r.group.id}`} className="bg-muted/40 absolute inset-x-0 border-b" style={{ top, height: ROW }}>
                    {date && (
                      <button
                        type="button"
                        aria-label={`${r.group.name}, ${fmt(date)}. Drag to move.`}
                        className="absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize touch-none p-1.5"
                        style={{ left: x(date) + dayW / 2 }}
                        onPointerDown={(e) => begin(e, "milestone", r.group.id, date, date)}
                        onPointerUp={(e) =>
                          end(
                            e,
                            () => undefined,
                            (d) => commitMilestone(r.group, d),
                          )
                        }
                        onPointerEnter={(e) =>
                          showTip(e, [r.group.name, fmt(date), `${r.group.done}/${r.group.total} tickets done`])
                        }
                        onPointerLeave={() => setTip(null)}
                      >
                        <Diamond className="fill-foreground text-card size-4 stroke-2" />
                      </button>
                    )}
                  </div>
                );
              }
              const t = r.ticket;
              const pos = position(t);
              const overdue = pos.end < today && t.status !== "done";
              const left = x(pos.start);
              const w = Math.max(spanDays(pos.start, pos.end) * dayW - 2, 6);
              const color = STATUS_META[t.status].color;
              const fromSprint = t.source === "sprint" && !overrides[t.id];
              return (
                <div key={t.id} className="absolute inset-x-0 border-b" style={{ top, height: ROW }}>
                  <div
                    role="slider"
                    tabIndex={0}
                    aria-label={`${projectKey}-${t.number} ${t.title}`}
                    aria-valuetext={`${fmtRange(pos.start, pos.end)}${overdue ? ", overdue" : ""}. Arrow keys move, Shift+arrows change the end, Enter opens.`}
                    aria-valuenow={dayNumber(pos.start) - origin}
                    className={cn(
                      "group focus-visible:ring-ring/50 absolute top-2 h-5 cursor-grab touch-none rounded outline-none focus-visible:ring-4 active:cursor-grabbing",
                      drag?.id === t.id && "ring-ring/40 z-10 ring-4",
                    )}
                    style={{
                      left: left + 1,
                      width: w,
                      background: fromSprint
                        ? `repeating-linear-gradient(135deg, ${color} 0 2px, color-mix(in oklch, ${color} 30%, transparent) 2px 6px)`
                        : color,
                      opacity: fromSprint ? 0.7 : 1,
                    }}
                    onPointerDown={(e) => begin(e, "move", t.id, pos.start, pos.end)}
                    onPointerUp={(e) =>
                      end(
                        e,
                        () => router.push(`/projects/${projectKey}/tickets/${t.number}`),
                        (s, en) => commitTicket(t, s, en),
                      )
                    }
                    onKeyDown={(e) => onBarKey(e, t)}
                    onPointerEnter={(e) =>
                      showTip(e, [
                        `${projectKey}-${t.number} · ${t.title}`,
                        `${fmtRange(pos.start, pos.end)} · ${STATUS_META[t.status].label}`,
                        t.assigneeName ? `Assignee: ${t.assigneeName}` : "Unassigned",
                        fromSprint ? "Dates from its sprint — drag to set its own" : overdue ? "Overdue" : "",
                      ])
                    }
                    onPointerLeave={() => !drag && setTip(null)}
                  >
                    {/* Resize handles */}
                    <span
                      aria-hidden
                      className="absolute inset-y-0 left-0 w-2 cursor-ew-resize rounded-l opacity-0 group-hover:bg-black/15 group-hover:opacity-100"
                      onPointerDown={(e) => begin(e, "start", t.id, pos.start, pos.end)}
                    />
                    <span
                      aria-hidden
                      className="absolute inset-y-0 right-0 w-2 cursor-ew-resize rounded-r opacity-0 group-hover:bg-black/15 group-hover:opacity-100"
                      onPointerDown={(e) => begin(e, "end", t.id, pos.start, pos.end)}
                    />
                  </div>
                  {overdue && (
                    <AlertTriangle aria-hidden className="text-danger absolute top-2.5 size-3.5" style={{ left: left + w + 5 }} />
                  )}
                </div>
              );
            })}

            {/* Milestone and today lines */}
            {milestones.map((g) => {
              const date = overrides[g.id]?.start ?? g.date!;
              return (
                <div
                  key={`ml-${g.id}`}
                  aria-hidden
                  className="bg-foreground/25 pointer-events-none absolute w-px"
                  style={{ left: x(date) + dayW / 2, top: ROW * 1.5, height }}
                />
              );
            })}
            <div
              aria-hidden
              className="pointer-events-none absolute z-10"
              style={{ left: x(today) + dayW / 2, top: ROW * 1.5, height }}
            >
              <div className="bg-primary h-full w-0.5 -translate-x-1/2" />
            </div>
            <div
              className="bg-primary text-primary-foreground pointer-events-none absolute z-30 -translate-x-1/2 rounded px-1.5 py-0.5 text-[10px] font-semibold"
              style={{ left: x(today) + dayW / 2, top: ROW * 1.5 - 9 }}
            >
              Today
            </div>
          </div>
        </div>
      </div>

      {rows.length === 0 && (
        <div className="text-muted-foreground flex items-center justify-center gap-2 border-t px-6 py-10 text-sm">
          <CalendarPlus className="size-4" /> No dated work yet: give tickets a start or due date, or plan a sprint.
        </div>
      )}

      {tip && tip.lines.some(Boolean) && (
        <div
          role="tooltip"
          className="bg-card text-foreground shadow-soft pointer-events-none fixed z-50 max-w-xs rounded-lg border px-3 py-2 text-xs"
          style={{ left: tip.x + 12, top: tip.y + 14 }}
        >
          {tip.lines.filter(Boolean).map((l, i) => (
            <div key={i} className={i === 0 ? "text-foreground font-medium" : "text-muted-foreground"}>
              {l}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
