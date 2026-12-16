"use client";

import { Play, Plus, Square } from "lucide-react";
import { useState } from "react";
import { completeSprintAction, createSprintAction, startSprintAction } from "@/actions/projects";
import { ActionButton } from "@/components/confirm-button";
import { ActionForm, FormField, SubmitButton } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/primitives";

export function NewSprintForm({ projectId, suggestedName }: { projectId: string; suggestedName: string }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button onClick={() => setOpen(true)}>
        <Plus /> New sprint
      </Button>
    );
  }
  return (
    <Card className="animate-fade-in w-full">
      <CardBody>
        <ActionForm
          action={createSprintAction.bind(null, projectId)}
          resetOnSuccess
          onSuccess={() => setOpen(false)}
          className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_150px_150px]"
        >
          <FormField name="name" label="Name" defaultValue={suggestedName} required autoFocus />
          <FormField name="startDate" label="Start" type="date" />
          <FormField name="endDate" label="End" type="date" />
          <FormField name="goal" label="Goal (optional)" placeholder="What does success look like?" className="sm:col-span-3" />
          <div className="flex justify-end gap-2 sm:col-span-3">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <SubmitButton pendingText="Creating…">Create sprint</SubmitButton>
          </div>
        </ActionForm>
      </CardBody>
    </Card>
  );
}

export function SprintControls({ projectId, sprintId, status }: { projectId: string; sprintId: string; status: string }) {
  if (status === "planned") {
    return (
      <ActionButton action={startSprintAction.bind(null, projectId, sprintId)} size="sm">
        <Play /> Start
      </ActionButton>
    );
  }
  if (status === "active") {
    return (
      <ActionButton action={completeSprintAction.bind(null, projectId, sprintId)} size="sm">
        <Square /> Complete
      </ActionButton>
    );
  }
  return null;
}
