"use client";

import { CalendarDays, Plus, Radar, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { createTicketAction, moveTicketAction } from "@/actions/tickets";
import { Avatar, LabelChip, PriorityIcon, StatusIcon, TicketKey, TypeIcon } from "@/components/tickets";
import type { TicketStatus } from "@/lib/db/schema";
import type { TicketRow } from "@/lib/queries";
import { BOARD_COLUMNS, STATUS_META, sortOrderBetween } from "@/lib/tickets";
import { cn } from "@/lib/utils";

type Props = {
  projectId: string;
  projectKey: string;
  tickets: TicketRow[];
  currentUserId: string;
  sprintId: string | null;
  today: string;
};

type Filter = "all" | "mine" | "unassigned";

export function Board({ projectId, projectKey, tickets, currentUserId, sprintId, today }: Props) {
  const router = useRouter();
  const [items, setItems] = useState(tickets);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<{ status: TicketStatus; beforeId: string | null } | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [, start] = useTransition();

  // Server data wins whenever it changes (after revalidation or navigation).
  const [serverTickets, setServerTickets] = useState(tickets);
  if (serverTickets !== tickets) {
    setServerTickets(tickets);
    setItems(tickets);
  }

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items.filter((t) => {
      if (filter === "mine" && t.assigneeId !== currentUserId) return false;
      if (filter === "unassigned" && t.assigneeId) return false;
      if (needle && !t.title.toLowerCase().includes(needle) && !`${projectKey}-${t.number}`.toLowerCase().includes(needle))
        return false;
      return true;
    });
  }, [items, filter, q, currentUserId, projectKey]);

  const columns = useMemo(
    () =>
      BOARD_COLUMNS.map((status) => ({
        status,
        cards: visible.filter((t) => t.status === status).sort((a, b) => a.sortOrder - b.sortOrder),
      })),
    [visible],
  );

  function drop(status: TicketStatus, beforeId: string | null) {
    const id = dragId;
    setDragId(null);
    setOver(null);
    if (!id || id === beforeId) return;
    const column = items.filter((t) => t.status === status && t.id !== id).sort((a, b) => a.sortOrder - b.sortOrder);
    const index = beforeId ? column.findIndex((t) => t.id === beforeId) : column.length;
    const prev = index > 0 ? column[index - 1].sortOrder : null;
    const next = index >= 0 && index < column.length ? column[index].sortOrder : null;
    const sortOrder = sortOrderBetween(prev, next);
    const moved = items.find((t) => t.id === id);
    if (!moved || (moved.status === status && moved.sortOrder === sortOrder)) return;

    setItems((all) => all.map((t) => (t.id === id ? { ...t, status, sortOrder } : t)));
    start(async () => {
      const result = await moveTicketAction(id, status, sortOrder);
      if (result.error) {
        toast.error(result.error);
        router.refresh();
      } else if (moved.status !== status) {
        toast.success(`${projectKey}-${moved.number} → ${STATUS_META[status].label}`);
      }
    });
  }

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-xs">
          <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter cards…"
            className="border-input bg-card focus-visible:border-primary focus-visible:ring-ring/30 h-9 w-full rounded-lg border pr-3 pl-9 text-sm shadow-xs outline-none focus-visible:ring-4"
          />
        </div>
        <div className="bg-muted/50 inline-flex rounded-lg border p-0.5 text-sm" role="radiogroup" aria-label="Assignee filter">
          {(["all", "mine", "unassigned"] as Filter[]).map((f) => (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={filter === f}
              onClick={() => setFilter(f)}
              className={cn(
                "text-muted-foreground rounded-md px-3 py-1 capitalize transition",
                filter === f && "bg-card text-foreground shadow-sm",
              )}
            >
              {f === "mine" ? "Assigned to me" : f}
            </button>
          ))}
        </div>
      </div>

      <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
        {columns.map(({ status, cards }) => (
          <section
            key={status}
            aria-label={STATUS_META[status].label}
            onDragOver={(e) => {
              e.preventDefault();
              if (!over || over.status !== status) setOver({ status, beforeId: null });
            }}
            onDrop={(e) => {
              e.preventDefault();
              drop(status, over?.status === status ? over.beforeId : null);
            }}
            className={cn(
              "bg-muted/40 dark:bg-muted/20 flex min-w-[250px] flex-1 snap-start flex-col rounded-xl border transition-colors",
              over?.status === status && dragId && "border-primary/50 bg-accent/40",
            )}
          >
            <header className="flex items-center gap-2 px-3 py-2.5">
              <StatusIcon status={status} />
              <h2 className="text-sm font-semibold">{STATUS_META[status].label}</h2>
              <span className="text-muted-foreground text-xs tabular-nums">{cards.length}</span>
            </header>
            <ol className="flex min-h-24 flex-1 flex-col gap-2 px-2 pb-2">
              {cards.map((t) => (
                <li
                  key={t.id}
                  draggable
                  onDragStart={(e) => {
                    setDragId(t.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragEnd={() => {
                    setDragId(null);
                    setOver(null);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (over?.beforeId !== t.id) setOver({ status, beforeId: t.id });
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    drop(status, t.id);
                  }}
                  className={cn("relative", dragId === t.id && "opacity-40")}
                >
                  {over?.beforeId === t.id && dragId && dragId !== t.id && (
                    <div className="bg-primary absolute -top-1.5 right-1 left-1 h-0.5 rounded-full" />
                  )}
                  <TicketCard ticket={t} projectKey={projectKey} today={today} />
                </li>
              ))}
              {over?.status === status && over.beforeId === null && dragId && <li className="bg-primary h-0.5 rounded-full" />}
            </ol>
            <QuickAdd projectId={projectId} status={status} sprintId={sprintId} onCreated={() => router.refresh()} />
          </section>
        ))}
      </div>
    </div>
  );
}

function TicketCard({ ticket: t, projectKey, today }: { ticket: TicketRow; projectKey: string; today: string }) {
  const overdue = t.dueDate && t.dueDate < today && t.status !== "done";
  return (
    <Link
      href={`/projects/${projectKey}/tickets/${t.number}`}
      draggable={false}
      className="bg-card hover:border-primary/40 hover:shadow-soft block cursor-grab rounded-lg border p-3 shadow-xs transition active:cursor-grabbing"
    >
      <div className="mb-1.5 flex items-center gap-2">
        <TypeIcon type={t.type} className="size-3.5" />
        <TicketKey value={`${projectKey}-${t.number}`} />
        {t.externalSource === "vigie" && (
          <span className="inline-flex items-center gap-1 rounded bg-orange-500/10 px-1.5 text-[10px] font-medium text-orange-600 dark:text-orange-400">
            <Radar className="size-3" /> Vigie
          </span>
        )}
        <PriorityIcon priority={t.priority} className="ml-auto" />
      </div>
      <p
        className={cn(
          "text-sm leading-snug font-medium",
          t.status === "done" && "text-muted-foreground decoration-muted-foreground/40 line-through",
        )}
      >
        {t.title}
      </p>
      {(t.labels.length > 0 || t.dueDate || t.estimate !== null || t.assigneeName) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {t.labels.slice(0, 3).map((l) => (
            <LabelChip key={l.id} name={l.name} color={l.color} />
          ))}
          {t.dueDate && (
            <span
              className={cn(
                "text-muted-foreground inline-flex items-center gap-1 text-[11px]",
                overdue && "text-danger font-medium",
              )}
            >
              <CalendarDays className="size-3" />
              {new Date(`${t.dueDate}T00:00:00`).toLocaleDateString("en", { month: "short", day: "numeric" })}
            </span>
          )}
          <span className="ml-auto flex items-center gap-1.5">
            {t.estimate !== null && (
              <span className="bg-muted text-muted-foreground rounded px-1.5 text-[11px] font-medium tabular-nums">
                {t.estimate}
              </span>
            )}
            <Avatar name={t.assigneeName} size="sm" />
          </span>
        </div>
      )}
    </Link>
  );
}

function QuickAdd({
  projectId,
  status,
  sprintId,
  onCreated,
}: {
  projectId: string;
  status: TicketStatus;
  sprintId: string | null;
  onCreated: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setTimeout(() => input.current?.focus());
        }}
        className="text-muted-foreground hover:bg-card hover:text-foreground m-2 mt-0 flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm transition"
      >
        <Plus className="size-4" /> Add ticket
      </button>
    );
  }
  return (
    <form
      className="m-2 mt-0"
      onSubmit={(e) => {
        e.preventDefault();
        const title = input.current?.value.trim();
        if (!title) return;
        const fd = new FormData();
        fd.set("title", title);
        fd.set("status", status);
        fd.set("stay", "1");
        if (sprintId) fd.set("sprintId", sprintId);
        start(async () => {
          const result = await createTicketAction(projectId, {}, fd);
          if (result.error) toast.error(result.error);
          else {
            toast.success(result.message);
            if (input.current) input.current.value = "";
            onCreated();
          }
        });
      }}
    >
      <input
        ref={input}
        disabled={pending}
        placeholder="Ticket title, then Enter"
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        onBlur={(e) => !e.target.value && setOpen(false)}
        className="border-primary bg-card ring-ring/20 h-9 w-full rounded-lg border px-3 text-sm shadow-xs ring-4 outline-none"
      />
    </form>
  );
}
