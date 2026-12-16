import type { Metadata } from "next";
import { deleteOrganizationAction, leaveOrganizationAction } from "@/actions/settings";
import { ConfirmButton } from "@/components/confirm-button";
import { Card, CardBody, CardHeader } from "@/components/ui/primitives";
import { hasRole, requireOrg } from "@/lib/auth/dal";
import { OrganizationForm } from "./settings-forms";

export const metadata: Metadata = { title: "Settings" };

export default async function GeneralSettingsPage() {
  const ctx = await requireOrg();
  const isOwner = ctx.role === "owner";
  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader title="Organization" description="Visible to all members." />
        <CardBody>
          <OrganizationForm name={ctx.org.name} slug={ctx.org.slug} disabled={!hasRole(ctx.role, "admin")} />
        </CardBody>
      </Card>
      <Card className="border-danger/30">
        <CardHeader title="Danger zone" />
        <CardBody className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium">{isOwner ? "Delete organization" : "Leave organization"}</p>
            <p className="text-muted-foreground text-sm">
              {isOwner
                ? "Permanently delete all projects, tickets and history."
                : "You will lose access to this organization immediately."}
            </p>
          </div>
          {isOwner ? (
            <ConfirmButton
              action={deleteOrganizationAction}
              title={`Delete ${ctx.org.name}?`}
              description="This permanently deletes every project, ticket, comment and member association. There is no undo."
              confirmLabel="Delete forever"
              variant="destructive"
            >
              Delete organization
            </ConfirmButton>
          ) : (
            <ConfirmButton
              action={leaveOrganizationAction}
              title="Leave organization?"
              description="An admin will need to invite you again."
              confirmLabel="Leave"
            >
              Leave
            </ConfirmButton>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
