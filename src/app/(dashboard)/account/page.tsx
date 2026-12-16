import type { Metadata } from "next";
import { deleteAccountAction } from "@/actions/settings";
import { ConfirmButton } from "@/components/confirm-button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/primitives";
import { requireUser } from "@/lib/auth/dal";
import { PasswordForm, ProfileForm } from "./account-forms";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
  const session = await requireUser();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Account" description={session.user.email} />
      <div className="grid gap-6">
        <Card>
          <CardHeader title="Profile" />
          <CardBody>
            <ProfileForm name={session.user.name} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Password" description="Changing your password signs you out everywhere else." />
          <CardBody>
            <PasswordForm />
          </CardBody>
        </Card>
        <Card className="border-danger/30">
          <CardHeader title="Delete account" description="Organizations you are the only owner of are deleted too." />
          <CardBody>
            <ConfirmButton
              action={deleteAccountAction}
              title="Delete your account?"
              description="This cannot be undone."
              confirmLabel="Delete my account"
              variant="destructive"
            >
              Delete account
            </ConfirmButton>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
