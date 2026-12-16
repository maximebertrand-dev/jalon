import { and, eq, gt, isNull } from "drizzle-orm";
import { MailCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { acceptInvitationAction } from "@/actions/auth";
import { ActionForm, FormField, SubmitButton } from "@/components/form";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/auth/session";
import { sha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { invitations, organizations } from "@/lib/db/schema";

export const metadata: Metadata = { title: "Join organization" };

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const [invite] = await db
    .select({ email: invitations.email, role: invitations.role, orgName: organizations.name })
    .from(invitations)
    .innerJoin(organizations, eq(organizations.id, invitations.organizationId))
    .where(and(eq(invitations.tokenHash, sha256(token)), isNull(invitations.acceptedAt), gt(invitations.expiresAt, new Date())))
    .limit(1);

  if (!invite) {
    return (
      <div className="text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Invitation expired</h1>
        <p className="text-muted-foreground mt-2 text-sm">Ask an admin of the organization to send you a new invitation.</p>
        <Button asChild className="mt-6" variant="outline">
          <Link href="/login">Go to sign in</Link>
        </Button>
      </div>
    );
  }

  const session = await getSession();
  return (
    <>
      <div className="bg-accent text-accent-foreground mb-4 inline-flex size-10 items-center justify-center rounded-xl">
        <MailCheck className="size-5" />
      </div>
      <h1 className="text-2xl font-semibold tracking-tight">Join {invite.orgName}</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        You&apos;ve been invited as <span className="text-foreground font-medium">{invite.role}</span>.
      </p>
      <ActionForm action={acceptInvitationAction} className="mt-8 grid gap-4">
        <input type="hidden" name="token" value={token} />
        {session ? (
          <p className="bg-muted/40 rounded-lg border p-3 text-sm">
            Signed in as <span className="font-medium">{session.user.email}</span>
          </p>
        ) : (
          <>
            <FormField name="email" label="Email" value={invite.email} disabled readOnly />
            <FormField name="name" label="Your name" autoComplete="name" required autoFocus />
            <FormField
              name="password"
              label="Choose a password"
              type="password"
              autoComplete="new-password"
              hint="At least 8 characters."
              required
            />
          </>
        )}
        <SubmitButton className="mt-2 w-full" size="lg" pendingText="Joining…">
          Accept invitation
        </SubmitButton>
      </ActionForm>
    </>
  );
}
