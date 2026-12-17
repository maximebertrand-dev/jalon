"use client";

import { CalendarPlus, Diamond, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createMilestoneAction, deleteMilestoneAction, updateMilestoneAction } from "@/actions/planning";
import { scheduleTicketAction } from "@/actions/tickets";
import { ConfirmButton } from "@/components/confirm-button";
import { ActionForm, FormField, SubmitButton } from "@/components/form";
import { Button } from "@/components/ui/button";
import { addDays } from "@/lib/planning";

type Milestone = { id: string; name: string; date: string; description: string | null; done: number; total: number };

const fmt = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function MilestoneForm({
  action,
  initial,
  onDone,
  submitLabel,
}: {
  action: Parameters<typeof ActionForm>[0]["action"];
  initial?: Partial<Milestone>;
  onDone: () => void;
  submitLabel: string;
}) {
  const router = useRouter();
  return (
    <ActionForm
      action={action}
      resetOnSuccess={!initial}
      onSuccess={() => {
        onDone();
        router.refresh();
      }}
      className="animate-fade-in grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px]"
    >
      <FormField name="name" label="Milestone" defaultValue={initial?.name} placeholder="Beta launch" required autoFocus />
      <FormField name="date" label="Date" type="date" defaultValue={initial?.date} required />
      <FormField
        name="description"
        label="Description (optional)"
        defaultValue={initial?.description ?? ""}
        placeholder="What must be true on that day?"
        className="sm:col-span-2"
      />
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton pendingText="Saving…">{submitLabel}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function MilestonePanel({ projectId, milestones, today }: { projectId: string; milestones: Milestone[]; today: string }) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Diamond className="size-4" /> Milestones
        </h2>
        {!adding && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <Plus /> New milestone
          </Button>
        )}
      </div>
      {adding && (
        <MilestoneForm
          action={createMilestoneAction.bind(null, projectId)}
          onDone={() => setAdding(false)}
          submitLabel="Add milestone"
        />
      )}
      {milestones.length === 0 && !adding && (
        <p className="text-muted-foreground text-sm">
          Milestones mark the dates that matter (a launch, a demo, a contract deadline). Link tickets to one from the ticket page.
        </p>
      )}
      <ul className="grid gap-2">
        {milestones.map((m) =>
          editing === m.id ? (
            <li key={m.id} className="rounded-lg border p-3">
              <MilestoneForm
                action={updateMilestoneAction.bind(null, projectId, m.id)}
                initial={m}
                onDone={() => setEditing(null)}
                submitLabel="Save"
              />
            </li>
          ) : (
            <li key={m.id} className="flex items-center gap-3 rounded-lg border px-3 py-2.5">
              <Diamond className="fill-foreground size-3.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-medium">{m.name}</span>
                  <span className="text-muted-foreground text-xs tabular-nums">{fmt(m.date)}</span>
                  {m.date < today && m.done < m.total && <span className="text-danger text-xs font-medium">Missed</span>}
                </div>
                {m.description && <p className="text-muted-foreground truncate text-xs">{m.description}</p>}
              </div>
              <div className="hidden w-32 sm:block">
                <div className="text-muted-foreground mb-1 text-right text-xs tabular-nums">
                  {m.done}/{m.total} done
                </div>
                <div className="bg-muted h-1.5 overflow-hidden rounded-full">
                  <div
                    className="bg-success h-full rounded-full"
                    style={{ width: `${m.total ? (m.done / m.total) * 100 : 0}%` }}
                  />
                </div>
              </div>
              <Button size="icon-sm" variant="ghost" aria-label={`Edit ${m.name}`} onClick={() => setEditing(m.id)}>
                <Pencil />
              </Button>
              <ConfirmButton
                action={deleteMilestoneAction.bind(null, projectId, m.id)}
                title={`Delete ${m.name}?`}
                description="Its tickets are kept and simply lose this milestone."
                size="icon-sm"
                variant="ghost"
              >
                <Trash2 />
              </ConfirmButton>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}

/** Puts an undated ticket on the timeline, starting today, for as many days as its estimate (capped to a week). */
export function ScheduleButton({ ticketId, estimate, today }: { ticketId: string; estimate: number | null; today: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const length = Math.min(Math.max(estimate ?? 1, 1), 5);
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await scheduleTicketAction(ticketId, today, addDays(today, length - 1));
          if (result.error) toast.error(result.error);
          else router.refresh();
        })
      }
    >
      <CalendarPlus /> Schedule
    </Button>
  );
}
