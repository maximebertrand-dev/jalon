"use client";

import { Check, Loader2, Pencil, Tag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { addCommentAction, setTicketLabelsAction, updateTicketFieldAction } from "@/actions/tickets";
import { ActionForm, SubmitButton } from "@/components/form";
import { Markdown } from "@/components/markdown";
import { LabelChip, PriorityIcon, StatusIcon, TypeIcon } from "@/components/tickets";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/overlays";
import { Input, Select, Textarea } from "@/components/ui/primitives";
import type { TicketPriority, TicketStatus, TicketType } from "@/lib/db/schema";
import { PRIORITY_META, STATUS_META, TICKET_PRIORITIES, TICKET_STATUSES, TICKET_TYPES, TYPE_META } from "@/lib/tickets";
import { cn } from "@/lib/utils";

type Option = { id: string; name: string };

function useFieldSaver(ticketId: string) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const save = (field: string, value: string, onDone?: () => void) =>
    start(async () => {
      const result = await updateTicketFieldAction(ticketId, field, value);
      if (result.error) toast.error(result.error);
      else {
        onDone?.();
        router.refresh();
      }
    });
  return { pending, save };
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-2 py-1.5">
      <span className="text-muted-foreground text-sm">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function TicketSidebar({
  ticket,
  people,
  sprints,
  milestones,
  labels,
  selectedLabels,
}: {
  ticket: {
    id: string;
    status: TicketStatus;
    priority: TicketPriority;
    type: TicketType;
    assigneeId: string | null;
    sprintId: string | null;
    milestoneId: string | null;
    estimate: number | null;
    startDate: string | null;
    dueDate: string | null;
  };
  people: Option[];
  sprints: Option[];
  milestones: Option[];
  labels: { id: string; name: string; color: string }[];
  selectedLabels: string[];
}) {
  const { pending, save } = useFieldSaver(ticket.id);
  const select = (field: string, value: string) => save(field, value);

  return (
    <div className={cn("transition-opacity", pending && "opacity-70")}>
      <Row label="Status">
        <div className="flex items-center gap-2">
          <StatusIcon status={ticket.status} />
          <Select aria-label="Status" value={ticket.status} onChange={(e) => select("status", e.target.value)} className="flex-1">
            {TICKET_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_META[s].label}
              </option>
            ))}
          </Select>
        </div>
      </Row>
      <Row label="Priority">
        <div className="flex items-center gap-2">
          <PriorityIcon priority={ticket.priority} />
          <Select
            aria-label="Priority"
            value={ticket.priority}
            onChange={(e) => select("priority", e.target.value)}
            className="flex-1"
          >
            {TICKET_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_META[p].label}
              </option>
            ))}
          </Select>
        </div>
      </Row>
      <Row label="Type">
        <div className="flex items-center gap-2">
          <TypeIcon type={ticket.type} />
          <Select aria-label="Type" value={ticket.type} onChange={(e) => select("type", e.target.value)} className="flex-1">
            {TICKET_TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_META[t].label}
              </option>
            ))}
          </Select>
        </div>
      </Row>
      <Row label="Assignee">
        <Select aria-label="Assignee" value={ticket.assigneeId ?? ""} onChange={(e) => select("assigneeId", e.target.value)}>
          <option value="">Unassigned</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </Row>
      <Row label="Sprint">
        <Select aria-label="Sprint" value={ticket.sprintId ?? ""} onChange={(e) => select("sprintId", e.target.value)}>
          <option value="">No sprint</option>
          {sprints.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </Row>
      <Row label="Milestone">
        <Select aria-label="Milestone" value={ticket.milestoneId ?? ""} onChange={(e) => select("milestoneId", e.target.value)}>
          <option value="">No milestone</option>
          {milestones.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </Select>
      </Row>
      <Row label="Estimate">
        <Input
          aria-label="Estimate"
          type="number"
          min={0}
          max={100}
          placeholder="Points"
          defaultValue={ticket.estimate ?? ""}
          key={`est-${ticket.estimate}`}
          onBlur={(e) => e.target.value !== String(ticket.estimate ?? "") && save("estimate", e.target.value)}
        />
      </Row>
      <Row label="Start date">
        <Input
          aria-label="Start date"
          type="date"
          defaultValue={ticket.startDate ?? ""}
          max={ticket.dueDate ?? undefined}
          key={`start-${ticket.startDate}`}
          onChange={(e) => save("startDate", e.target.value)}
        />
      </Row>
      <Row label="Due date">
        <Input
          aria-label="Due date"
          type="date"
          defaultValue={ticket.dueDate ?? ""}
          min={ticket.startDate ?? undefined}
          key={`due-${ticket.dueDate}`}
          onChange={(e) => save("dueDate", e.target.value)}
        />
      </Row>
      <Row label="Labels">
        <LabelPicker ticketId={ticket.id} labels={labels} selected={selectedLabels} />
      </Row>
    </div>
  );
}

function LabelPicker({
  ticketId,
  labels,
  selected,
}: {
  ticketId: string;
  labels: { id: string; name: string; color: string }[];
  selected: string[];
}) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const toggle = (id: string) => {
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
    start(async () => {
      const result = await setTicketLabelsAction(ticketId, next);
      if (result.error) toast.error(result.error);
      router.refresh();
    });
  };
  const chosen = labels.filter((l) => selected.includes(l.id));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="border-input bg-card hover:bg-muted/40 flex min-h-9 w-full flex-wrap items-center gap-1 rounded-lg border px-2 py-1.5 text-left text-sm shadow-xs">
        {pending && <Loader2 className="text-muted-foreground size-3.5 animate-spin" />}
        {chosen.length === 0 ? (
          <span className="text-muted-foreground inline-flex items-center gap-1.5">
            <Tag className="size-3.5" /> Add labels
          </span>
        ) : (
          chosen.map((l) => <LabelChip key={l.id} name={l.name} color={l.color} />)
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        {labels.length === 0 && <p className="text-muted-foreground px-2.5 py-1.5 text-xs">Create labels in project settings.</p>}
        {labels.map((l) => (
          <DropdownMenuItem
            key={l.id}
            onSelect={(e) => {
              e.preventDefault();
              toggle(l.id);
            }}
          >
            <span className="size-2 rounded-full" style={{ background: l.color }} />
            <span className="flex-1">{l.name}</span>
            {selected.includes(l.id) && <Check className="!text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function EditableTitle({ ticketId, title }: { ticketId: string; title: string }) {
  const { pending, save } = useFieldSaver(ticketId);
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  if (!editing) {
    return (
      <h1
        className="group cursor-text text-2xl font-semibold tracking-tight"
        onClick={() => {
          setEditing(true);
          setTimeout(() => input.current?.select());
        }}
      >
        {title}
        <Pencil className="text-muted-foreground ml-2 inline size-4 opacity-0 transition group-hover:opacity-100" />
      </h1>
    );
  }
  const commit = () => {
    const value = input.current?.value.trim() ?? "";
    if (!value || value === title) return setEditing(false);
    save("title", value, () => setEditing(false));
  };
  return (
    <input
      ref={input}
      defaultValue={title}
      disabled={pending}
      aria-label="Title"
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") setEditing(false);
      }}
      className="border-primary bg-card ring-ring/20 w-full rounded-lg border px-2 py-1 text-2xl font-semibold tracking-tight ring-4 outline-none"
    />
  );
}

export function EditableDescription({ ticketId, description }: { ticketId: string; description: string | null }) {
  const { pending, save } = useFieldSaver(ticketId);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(description ?? "");

  if (!editing) {
    return (
      <div className="group relative">
        {description ? (
          <Markdown>{description}</Markdown>
        ) : (
          <p className="text-muted-foreground text-sm italic">No description.</p>
        )}
        <Button
          size="sm"
          variant="ghost"
          className="absolute -top-1 right-0 opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100"
          onClick={() => {
            setDraft(description ?? "");
            setEditing(true);
          }}
        >
          <Pencil /> Edit
        </Button>
      </div>
    );
  }
  return (
    <div className="grid gap-2">
      <Textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        rows={10}
        autoFocus
        aria-label="Description"
        className="font-mono text-[13px]"
      />
      <div className="flex items-center justify-between">
        <span className="text-muted-foreground text-xs">Markdown supported</span>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
            Cancel
          </Button>
          <Button size="sm" disabled={pending} onClick={() => save("description", draft, () => setEditing(false))}>
            {pending && <Loader2 className="animate-spin" />} Save
          </Button>
        </div>
      </div>
    </div>
  );
}

export function CommentForm({ ticketId }: { ticketId: string }) {
  const router = useRouter();
  return (
    <ActionForm
      action={addCommentAction.bind(null, ticketId)}
      resetOnSuccess
      onSuccess={() => router.refresh()}
      className="grid gap-2"
    >
      <Textarea
        name="body"
        rows={3}
        placeholder="Leave a comment… (Markdown supported, Ctrl+Enter to send)"
        aria-label="Comment"
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit();
        }}
      />
      <div className="flex justify-end">
        <SubmitButton size="sm" pendingText="Sending…">
          Comment
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
