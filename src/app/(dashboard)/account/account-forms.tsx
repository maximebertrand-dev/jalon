"use client";

import { changePasswordAction, updateProfileAction } from "@/actions/settings";
import { ActionForm, FormField, SubmitButton } from "@/components/form";

export function ProfileForm({ name }: { name: string }) {
  return (
    <ActionForm action={updateProfileAction} className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
      <FormField name="name" label="Display name" defaultValue={name} autoComplete="name" required />
      <SubmitButton pendingText="Saving…">Save</SubmitButton>
    </ActionForm>
  );
}

export function PasswordForm() {
  return (
    <ActionForm action={changePasswordAction} resetOnSuccess className="grid gap-4 sm:grid-cols-3">
      <FormField name="current" label="Current password" type="password" autoComplete="current-password" required />
      <FormField name="password" label="New password" type="password" autoComplete="new-password" required />
      <FormField name="confirm" label="Confirm" type="password" autoComplete="new-password" required />
      <div className="flex justify-end sm:col-span-3">
        <SubmitButton pendingText="Updating…">Change password</SubmitButton>
      </div>
    </ActionForm>
  );
}
