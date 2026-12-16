import { Trash2 } from "lucide-react";
import type { Metadata } from "next";
import { changeMemberRoleAction, removeMemberAction, revokeInvitationAction } from "@/actions/settings";
import { ActionButton, ConfirmButton } from "@/components/confirm-button";
import { Badge, Card, CardBody, CardHeader, Table, Td, Th } from "@/components/ui/primitives";
import { hasRole, requireOrg } from "@/lib/auth/dal";
import { listMembers } from "@/lib/queries";
import { timeAgo } from "@/lib/utils";
import { InviteForm } from "../settings-forms";

export const metadata: Metadata = { title: "Members" };

export default async function MembersPage() {
  const ctx = await requireOrg();
  const { members, pending } = await listMembers(ctx.org.id);
  const canManage = hasRole(ctx.role, "admin");
  const isOwner = ctx.role === "owner";

  return (
    <div className="grid gap-6">
      {canManage && (
        <Card>
          <CardHeader
            title="Invite a teammate"
            description="Admins manage projects, integrations and members. Members create and work on tickets."
          />
          <CardBody>
            <InviteForm />
          </CardBody>
        </Card>
      )}
      <Card>
        <CardHeader title={`Members · ${members.length}`} />
        <Table>
          <thead>
            <tr>
              <Th>User</Th>
              <Th>Role</Th>
              <Th className="hidden sm:table-cell">Joined</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id}>
                <Td>
                  <div className="font-medium">
                    {m.name} {m.id === ctx.user.id && <span className="text-muted-foreground text-xs">(you)</span>}
                  </div>
                  <div className="text-muted-foreground text-xs">{m.email}</div>
                </Td>
                <Td>
                  <Badge tone={m.role === "owner" ? "primary" : "neutral"} className="capitalize">
                    {m.role}
                  </Badge>
                </Td>
                <Td className="text-muted-foreground hidden sm:table-cell">{timeAgo(m.joinedAt)}</Td>
                <Td className="text-right">
                  {m.id !== ctx.user.id && m.role !== "owner" && (
                    <div className="flex justify-end gap-1">
                      {isOwner && (
                        <ActionButton
                          action={changeMemberRoleAction.bind(null, m.id, m.role === "admin" ? "member" : "admin")}
                          size="sm"
                          variant="ghost"
                          successMessage="Role updated"
                        >
                          Make {m.role === "admin" ? "member" : "admin"}
                        </ActionButton>
                      )}
                      {canManage && (
                        <ConfirmButton
                          action={removeMemberAction.bind(null, m.id)}
                          title={`Remove ${m.name}?`}
                          description="They will lose access immediately."
                          confirmLabel="Remove"
                          size="icon-sm"
                          variant="ghost"
                        >
                          <Trash2 />
                        </ConfirmButton>
                      )}
                    </div>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      {pending.length > 0 && (
        <Card>
          <CardHeader title="Pending invitations" />
          <ul className="divide-y">
            {pending.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <span>
                  {i.email} <Badge className="ml-2 capitalize">{i.role}</Badge>
                </span>
                {canManage && (
                  <ActionButton
                    action={revokeInvitationAction.bind(null, i.id)}
                    size="sm"
                    variant="ghost"
                    successMessage="Invitation revoked"
                  >
                    Revoke
                  </ActionButton>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
