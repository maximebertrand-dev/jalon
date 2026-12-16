"use client";

import { KeyRound, UserPlus } from "lucide-react";
import { useState } from "react";
import { createApiKeyAction, inviteMemberAction, updateOrganizationAction } from "@/actions/settings";
import { CopyField } from "@/components/copy-field";
import { ActionForm, FormField, SubmitButton } from "@/components/form";
import { Field, Select } from "@/components/ui/primitives";

export function OrganizationForm({ name, slug, disabled }: { name: string; slug: string; disabled: boolean }) {
  return (
    <ActionForm action={updateOrganizationAction} className="grid gap-4 sm:grid-cols-2">
      <FormField name="name" label="Name" defaultValue={name} disabled={disabled} required />
      <FormField name="slug" label="Slug" defaultValue={slug} disabled={disabled} hint="Used in URLs and the API." required />
      {!disabled && (
        <div className="flex justify-end sm:col-span-2">
          <SubmitButton pendingText="Saving…">Save</SubmitButton>
        </div>
      )}
    </ActionForm>
  );
}

export function InviteForm() {
  const [link, setLink] = useState<string | null>(null);
  return (
    <div className="grid gap-4">
      <ActionForm
        action={inviteMemberAction}
        resetOnSuccess
        onSuccess={(s) => setLink(s.data?.link ?? null)}
        className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_140px_auto] sm:items-end"
      >
        <FormField name="email" label="Email" type="email" placeholder="teammate@company.com" required />
        <Field label="Role" htmlFor="role">
          <Select id="role" name="role" defaultValue="member">
            <option value="member">Member</option>
            <option value="admin">Admin</option>
          </Select>
        </Field>
        <SubmitButton pendingText="Inviting…">
          <UserPlus /> Invite
        </SubmitButton>
      </ActionForm>
      {link && (
        <div className="animate-fade-in grid gap-1.5">
          <p className="text-muted-foreground text-xs">Share this link if the e-mail doesn&apos;t arrive (valid 7 days):</p>
          <CopyField value={link} />
        </div>
      )}
    </div>
  );
}

export function ApiKeyForm() {
  const [secret, setSecret] = useState<string | null>(null);
  return (
    <div className="grid gap-4">
      <ActionForm
        action={createApiKeyAction}
        resetOnSuccess
        onSuccess={(s) => setSecret(s.data?.secret ?? null)}
        className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
      >
        <FormField name="name" label="Key name" placeholder="Terraform, CI pipeline…" required />
        <SubmitButton pendingText="Creating…">
          <KeyRound /> Create key
        </SubmitButton>
      </ActionForm>
      {secret && (
        <div className="border-warning/40 bg-warning/10 animate-fade-in grid gap-1.5 rounded-lg border p-3">
          <p className="text-xs font-medium">Copy your key now — it won&apos;t be shown again.</p>
          <CopyField value={secret} className="bg-card" />
        </div>
      )}
    </div>
  );
}
