"use client";

import { Radar, RefreshCw, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { connectVigieAction, createLabelAction, deleteLabelAction, updateVigieSettingsAction } from "@/actions/projects";
import { CopyField } from "@/components/copy-field";
import { ActionForm, FormField, SubmitButton } from "@/components/form";
import { LabelChip } from "@/components/tickets";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/overlays";
import { Field, Label, Select } from "@/components/ui/primitives";
import type { VigieSettings } from "@/lib/db/schema";

export function LabelsEditor({
  projectId,
  labels,
  canDelete,
}: {
  projectId: string;
  labels: { id: string; name: string; color: string }[];
  canDelete: boolean;
}) {
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        {labels.map((l) => (
          <span key={l.id} className="inline-flex items-center gap-1">
            <LabelChip name={l.name} color={l.color} />
            {canDelete && (
              <button
                type="button"
                disabled={pending}
                onClick={() => start(() => deleteLabelAction(projectId, l.id))}
                className="text-muted-foreground hover:bg-muted hover:text-danger rounded p-0.5"
                aria-label={`Delete label ${l.name}`}
              >
                <Trash2 className="size-3.5" />
              </button>
            )}
          </span>
        ))}
        {labels.length === 0 && <p className="text-muted-foreground text-sm">No labels yet.</p>}
      </div>
      <ActionForm
        action={createLabelAction.bind(null, projectId)}
        resetOnSuccess
        className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_100px_auto] sm:items-end"
      >
        <FormField name="name" label="New label" placeholder="performance" required />
        <Field label="Color" htmlFor="label-color">
          <input
            id="label-color"
            name="color"
            type="color"
            defaultValue="#0ea5e9"
            className="bg-card h-9 w-full cursor-pointer rounded-lg border p-1"
          />
        </Field>
        <SubmitButton pendingText="Adding…">Add label</SubmitButton>
      </ActionForm>
    </div>
  );
}

export function VigieConnect({ projectId, connected }: { projectId: string; connected: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-3">
      <Button
        variant={connected ? "outline" : "default"}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await connectVigieAction(projectId);
            if (r.error) toast.error(r.error);
            else {
              setUrl(r.data?.url ?? null);
              toast.success(r.message);
            }
          })
        }
        className="w-fit"
      >
        {connected ? <RefreshCw /> : <Radar />} {connected ? "Regenerate webhook URL" : "Connect Vigie"}
      </Button>
      {url && (
        <div className="border-warning/40 bg-warning/10 animate-fade-in grid gap-2 rounded-lg border p-3">
          <p className="text-xs font-medium">
            Copy this URL now — it won&apos;t be shown again{connected ? " (the previous one stops working)" : ""}.
          </p>
          <CopyField value={url} className="bg-card" />
          <ol className="text-muted-foreground list-decimal pl-5 text-xs">
            <li>
              In Vigie, open <strong>Notifications → Add a channel → Webhook</strong>.
            </li>
            <li>
              Paste the URL above and save, then click <strong>Test</strong>.
            </li>
            <li>Outages and incidents now open tickets here, and close them when Vigie reports a recovery.</li>
          </ol>
        </div>
      )}
    </div>
  );
}

export function VigieSettingsForm({
  projectId,
  settings,
  people,
}: {
  projectId: string;
  settings: VigieSettings;
  people: { id: string; name: string }[];
}) {
  return (
    <ActionForm action={updateVigieSettingsAction.bind(null, projectId)} className="grid gap-4 sm:grid-cols-2">
      <FormField
        name="baseUrl"
        label="Vigie URL"
        type="url"
        defaultValue={settings.baseUrl ?? ""}
        placeholder="https://status.example.com"
      />
      <FormField
        name="statusPageSlug"
        label="Status page slug"
        defaultValue={settings.statusPageSlug ?? ""}
        placeholder="acme"
        hint="Shows live service health in the project header."
      />
      <Field label="Assign incident tickets to" htmlFor="defaultAssigneeId">
        <Select id="defaultAssigneeId" name="defaultAssigneeId" defaultValue={settings.defaultAssigneeId ?? ""}>
          <option value="">Nobody</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </Field>
      <div className="flex items-center gap-3 self-end pb-2">
        <Switch id="autoClose" name="autoClose" value="on" defaultChecked={settings.autoClose} />
        <Label htmlFor="autoClose" className="font-normal">
          Close tickets when Vigie reports a recovery
        </Label>
      </div>
      <div className="flex justify-end sm:col-span-2">
        <SubmitButton pendingText="Saving…">Save integration</SubmitButton>
      </div>
    </ActionForm>
  );
}
