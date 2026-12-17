"use client";

import { createTicketAction } from "@/actions/tickets";
import { ActionForm, FormField, SubmitButton, useFormState } from "@/components/form";
import { Card, CardBody, Field, Select, Textarea } from "@/components/ui/primitives";
import type { TicketStatus } from "@/lib/db/schema";
import { PRIORITY_META, STATUS_META, TICKET_PRIORITIES, TICKET_STATUSES, TICKET_TYPES, TYPE_META } from "@/lib/tickets";

type Option = { id: string; name: string };

function Description() {
  const state = useFormState();
  return (
    <Field label="Description" htmlFor="description" hint="Markdown supported." error={state.fieldErrors?.description}>
      <Textarea
        id="description"
        name="description"
        rows={8}
        placeholder={"## Context\n\n## Acceptance criteria\n- [ ] …"}
        className="font-mono text-[13px]"
      />
    </Field>
  );
}

export function NewTicketForm({
  projectId,
  people,
  sprints,
  milestones = [],
  labels,
  defaultStatus = "todo",
  defaultSprintId,
}: {
  projectId: string;
  people: Option[];
  sprints: Option[];
  milestones?: Option[];
  labels: { id: string; name: string; color: string }[];
  defaultStatus?: TicketStatus;
  defaultSprintId?: string | null;
}) {
  return (
    <ActionForm action={createTicketAction.bind(null, projectId)} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <Card>
        <CardBody className="grid gap-5">
          <FormField name="title" label="Title" placeholder="Short, actionable summary" required autoFocus />
          <Description />
        </CardBody>
      </Card>
      <div className="grid content-start gap-4">
        <Card>
          <CardBody className="grid gap-4">
            <Field label="Type" htmlFor="type">
              <Select id="type" name="type" defaultValue="task">
                {TICKET_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TYPE_META[t].label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status" htmlFor="status">
              <Select id="status" name="status" defaultValue={defaultStatus}>
                {TICKET_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_META[s].label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Priority" htmlFor="priority">
              <Select id="priority" name="priority" defaultValue="none">
                {TICKET_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_META[p].label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Assignee" htmlFor="assigneeId">
              <Select id="assigneeId" name="assigneeId" defaultValue="">
                <option value="">Unassigned</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Sprint" htmlFor="sprintId">
              <Select id="sprintId" name="sprintId" defaultValue={defaultSprintId ?? ""}>
                <option value="">No sprint</option>
                {sprints.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            {milestones.length > 0 && (
              <Field label="Milestone" htmlFor="milestoneId">
                <Select id="milestoneId" name="milestoneId" defaultValue="">
                  <option value="">No milestone</option>
                  {milestones.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <FormField name="estimate" label="Estimate" type="number" min={0} max={100} placeholder="pts" />
            <div className="grid grid-cols-2 gap-3">
              <FormField name="startDate" label="Start date" type="date" />
              <FormField name="dueDate" label="Due date" type="date" />
            </div>
            {labels.length > 0 && (
              <fieldset className="grid gap-1.5">
                <legend className="mb-1.5 text-sm font-medium">Labels</legend>
                <div className="flex flex-wrap gap-1.5">
                  {labels.map((l) => (
                    <label
                      key={l.id}
                      className="hover:bg-muted has-[:checked]:border-primary has-[:checked]:bg-accent inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition"
                    >
                      <input type="checkbox" name="labelIds" value={l.id} className="sr-only" />
                      <span className="size-1.5 rounded-full" style={{ background: l.color }} />
                      {l.name}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          </CardBody>
        </Card>
        <SubmitButton pendingText="Creating…">Create ticket</SubmitButton>
      </div>
    </ActionForm>
  );
}
