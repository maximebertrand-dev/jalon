"use client";

import { signupAction } from "@/actions/auth";
import { ActionForm, FormField, SubmitButton } from "@/components/form";

export function SignupForm({ cta, orgPlaceholder }: { cta: string; orgPlaceholder: string }) {
  return (
    <ActionForm action={signupAction} className="mt-8 grid gap-4">
      <FormField name="name" label="Your name" autoComplete="name" placeholder="Ada Lovelace" required autoFocus />
      <FormField name="email" label="Work email" type="email" autoComplete="email" placeholder="ada@company.com" required />
      <FormField
        name="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        hint="At least 8 characters."
        required
      />
      <FormField name="organization" label="Organization" placeholder={orgPlaceholder} required />
      <SubmitButton className="mt-2 w-full" size="lg" pendingText="Creating your workspace…">
        {cta}
      </SubmitButton>
    </ActionForm>
  );
}
