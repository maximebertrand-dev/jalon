import type { Metadata } from "next";
import { createOrganizationAction } from "@/actions/auth";
import { ActionForm, FormField, SubmitButton } from "@/components/form";
import { requireUser } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Create an organization" };

export default async function OnboardingPage() {
  const session = await requireUser();
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Create an organization</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        Hi {session.user.name.split(" ")[0]}, workspaces group your projects, tickets and teammates.
      </p>
      <ActionForm action={createOrganizationAction} className="mt-8 grid gap-4">
        <FormField name="name" label="Organization name" placeholder="Acme Inc." required autoFocus />
        <SubmitButton className="mt-2 w-full" size="lg" pendingText="Creating…">
          Continue
        </SubmitButton>
      </ActionForm>
    </>
  );
}
