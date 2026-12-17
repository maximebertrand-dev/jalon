"use client";

import {
  ArrowRightLeft,
  MoreHorizontal,
  Pencil,
  Plus,
  ShieldAlert,
  Sparkles,
  Ticket,
  Trash2,
  TrendingUp,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  addSwotItemAction,
  deleteSwotItemAction,
  moveSwotItemAction,
  swotItemToTicketAction,
  updateSwotItemAction,
} from "@/actions/planning";
import { ActionForm } from "@/components/form";
import { StatusIcon } from "@/components/tickets";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/overlays";
import type { SwotQuadrant, TicketStatus } from "@/lib/db/schema";
import { SWOT_META, SWOT_QUADRANTS } from "@/lib/planning";
import { cn } from "@/lib/utils";

export type SwotItemView = {
  id: string;
  quadrant: SwotQuadrant;
  body: string;
  ticketNumber: number | null;
  ticketStatus: TicketStatus | null;
};

const STYLE: Record<SwotQuadrant, { icon: typeof Sparkles; accent: string }> = {
  strength: { icon: Sparkles, accent: "border-t-success" },
  weakness: { icon: Wrench, accent: "border-t-warning" },
  opportunity: { icon: TrendingUp, accent: "border-t-primary" },
  threat: { icon: ShieldAlert, accent: "border-t-danger" },
};

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ error?: string; message?: string; ok?: boolean }>) =>
    start(async () => {
      const result = await fn();
      if (result.error) toast.error(result.error);
      else {
        if (result.message) toast.success(result.message);
        router.refresh();
      }
    });
  return { pending, run };
}

function Item({ item, projectKey }: { item: SwotItemView; projectKey: string }) {
  const { pending, run } = useRun();
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);

  const save = () => {
    const value = input.current?.value.trim() ?? "";
    setEditing(false);
    if (value && value !== item.body) run(() => updateSwotItemAction(item.id, value));
  };

  return (
    <li className={cn("group hover:bg-muted/40 flex items-start gap-2 rounded-lg px-2 py-1.5", pending && "opacity-60")}>
      <span className="bg-muted-foreground/50 mt-2 size-1.5 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1">
        {editing ? (
          <textarea
            ref={input}
            defaultValue={item.body}
            aria-label="Edit item"
            rows={2}
            autoFocus
            maxLength={300}
            onBlur={save}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                save();
              }
              if (e.key === "Escape") setEditing(false);
            }}
            className="border-primary bg-card ring-ring/20 w-full resize-none rounded-md border px-2 py-1 text-sm ring-4 outline-none"
          />
        ) : (
          <p className="cursor-text text-sm break-words" onDoubleClick={() => setEditing(true)}>
            {item.body}
          </p>
        )}
        {item.ticketNumber !== null && item.ticketStatus && (
          <Link
            href={`/projects/${projectKey}/tickets/${item.ticketNumber}`}
            className="text-muted-foreground hover:text-foreground mt-1 inline-flex items-center gap-1 text-xs"
          >
            <StatusIcon status={item.ticketStatus} className="size-3" /> {projectKey}-{item.ticketNumber}
          </Link>
        )}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Item actions"
          className="text-muted-foreground hover:bg-muted hover:text-foreground rounded-md p-1 opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
        >
          <MoreHorizontal className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem onSelect={() => setEditing(true)}>
            <Pencil /> Edit
          </DropdownMenuItem>
          {item.ticketNumber === null && (
            <DropdownMenuItem onSelect={() => run(() => swotItemToTicketAction(item.id))}>
              <Ticket /> Create a ticket
            </DropdownMenuItem>
          )}
          {SWOT_QUADRANTS.filter((q) => q !== item.quadrant).map((q) => (
            <DropdownMenuItem key={q} onSelect={() => run(() => moveSwotItemAction(item.id, q))}>
              <ArrowRightLeft /> Move to {SWOT_META[q].label}
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem className="text-danger" onSelect={() => run(() => deleteSwotItemAction(item.id))}>
            <Trash2 /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

function Quadrant({
  quadrant,
  items,
  projectId,
  projectKey,
}: {
  quadrant: SwotQuadrant;
  items: SwotItemView[];
  projectId: string;
  projectKey: string;
}) {
  const router = useRouter();
  const meta = SWOT_META[quadrant];
  const Icon = STYLE[quadrant].icon;
  return (
    <section
      aria-labelledby={`swot-${quadrant}`}
      className={cn("bg-card shadow-soft flex min-h-64 flex-col rounded-xl border border-t-4", STYLE[quadrant].accent)}
    >
      <header className="flex items-start gap-2 px-4 pt-3 pb-2">
        <Icon className="text-muted-foreground mt-0.5 size-4 shrink-0" />
        <div className="min-w-0 flex-1">
          <h2 id={`swot-${quadrant}`} className="font-semibold tracking-tight">
            {meta.label} <span className="text-muted-foreground text-xs font-normal">{items.length || ""}</span>
          </h2>
          <p className="text-muted-foreground text-xs">{meta.hint}</p>
        </div>
        <span className="text-muted-foreground bg-muted rounded px-1.5 py-0.5 text-[10px] font-medium tracking-wide uppercase">
          {meta.scope}
        </span>
      </header>
      <ul className="grid flex-1 content-start gap-0.5 px-2">
        {items.map((item) => (
          <Item key={item.id} item={item} projectKey={projectKey} />
        ))}
      </ul>
      <ActionForm
        action={addSwotItemAction.bind(null, projectId)}
        resetOnSuccess
        onSuccess={() => router.refresh()}
        className="flex items-center gap-1 border-t px-2 py-2"
      >
        <input type="hidden" name="quadrant" value={quadrant} />
        <Plus className="text-muted-foreground ml-1 size-4 shrink-0" />
        <input
          name="body"
          aria-label={`Add to ${meta.label}`}
          placeholder={meta.placeholder}
          maxLength={300}
          autoComplete="off"
          className="placeholder:text-muted-foreground/70 min-w-0 flex-1 bg-transparent px-1 py-1 text-sm outline-none"
        />
        <Button type="submit" size="sm" variant="ghost">
          Add
        </Button>
      </ActionForm>
    </section>
  );
}

export function SwotBoard({ projectId, projectKey, items }: { projectId: string; projectKey: string; items: SwotItemView[] }) {
  return (
    <div className="grid gap-4">
      <div className="text-muted-foreground hidden grid-cols-[auto_1fr_1fr] gap-4 text-center text-xs font-medium md:grid">
        <span className="w-4" />
        <span>Helpful</span>
        <span>Harmful</span>
      </div>
      <div className="grid gap-4 md:grid-cols-[auto_1fr_1fr]">
        <span className="text-muted-foreground hidden self-center text-xs font-medium [writing-mode:vertical-rl] md:block md:rotate-180">
          Internal
        </span>
        {(["strength", "weakness"] as const).map((q) => (
          <Quadrant
            key={q}
            quadrant={q}
            items={items.filter((i) => i.quadrant === q)}
            projectId={projectId}
            projectKey={projectKey}
          />
        ))}
        <span className="text-muted-foreground hidden self-center text-xs font-medium [writing-mode:vertical-rl] md:block md:rotate-180">
          External
        </span>
        {(["opportunity", "threat"] as const).map((q) => (
          <Quadrant
            key={q}
            quadrant={q}
            items={items.filter((i) => i.quadrant === q)}
            projectId={projectId}
            projectKey={projectKey}
          />
        ))}
      </div>
    </div>
  );
}
