"use client";

import { useState } from "react";
import { ActionForm, FormField, SubmitButton, useFormState } from "@/components/form";
import { Card, CardBody, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import type { ActionState } from "@/lib/action";
import { suggestProjectKey } from "@/lib/tickets";

const COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#ec4899", "#8b5cf6", "#64748b"];

type Props = {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  people: { id: string; name: string }[];
  project?: { name: string; key: string; description: string | null; color: string; leadId: string | null };
  submitLabel: string;
};

export function ProjectForm(props: Props) {
  return (
    <ActionForm action={props.action}>
      <Fields {...props} />
    </ActionForm>
  );
}

function Fields({ people, project, submitLabel }: Props) {
  const state = useFormState();
  const [name, setName] = useState(project?.name ?? "");
  const [key, setKey] = useState(project?.key ?? "");
  const [touched, setTouched] = useState(Boolean(project));
  const [color, setColor] = useState(project?.color ?? COLORS[0]);

  return (
    <Card>
      <CardBody className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_160px]">
        <FormField
          name="name"
          label="Project name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!touched) setKey(suggestProjectKey(e.target.value));
          }}
          placeholder="Website redesign"
          required
          autoFocus={!project}
        />
        <Field label="Key" htmlFor="key" error={state.fieldErrors?.key} hint={`Tickets: ${key || "KEY"}-1, ${key || "KEY"}-2…`}>
          <Input
            id="key"
            name="key"
            value={key}
            maxLength={6}
            onChange={(e) => {
              setTouched(true);
              setKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
            }}
            className="font-mono uppercase"
            required
          />
        </Field>
        <Field label="Description" htmlFor="description" className="sm:col-span-2">
          <Textarea
            id="description"
            name="description"
            rows={2}
            defaultValue={project?.description ?? ""}
            placeholder="What is this project about?"
          />
        </Field>
        <Field label="Lead" htmlFor="leadId">
          <Select id="leadId" name="leadId" defaultValue={project?.leadId ?? ""}>
            <option value="">No lead</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Color" htmlFor="color">
          <input type="hidden" name="color" value={color} />
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Color">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={color === c}
                aria-label={c}
                onClick={() => setColor(c)}
                className="ring-offset-card aria-checked:ring-foreground size-7 rounded-lg ring-offset-2 transition aria-checked:ring-2"
                style={{ background: c }}
              />
            ))}
          </div>
        </Field>
        <div className="flex justify-end sm:col-span-2">
          <SubmitButton pendingText="Saving…">{submitLabel}</SubmitButton>
        </div>
      </CardBody>
    </Card>
  );
}
