import type { Metadata } from "next";
import { togglePlatformAdminAction } from "@/actions/admin";
import { ActionButton } from "@/components/confirm-button";
import { Badge, Card, Table, Td, Th } from "@/components/ui/primitives";
import { requirePlatformAdmin } from "@/lib/auth/dal";
import { listAllUsers } from "@/lib/queries";
import { timeAgo } from "@/lib/utils";

export const metadata: Metadata = { title: "Users · Admin" };

export default async function AdminUsersPage() {
  const session = await requirePlatformAdmin();
  const rows = await listAllUsers();
  return (
    <Card>
      <Table>
        <thead>
          <tr>
            <Th>User</Th>
            <Th className="text-right">Orgs</Th>
            <Th className="hidden md:table-cell">Signed up</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {rows.map(({ user, organizations }) => (
            <tr key={user.id}>
              <Td>
                <div className="flex items-center gap-2 font-medium">
                  {user.name} {user.isPlatformAdmin && <Badge tone="primary">Admin</Badge>}
                </div>
                <div className="text-muted-foreground text-xs">{user.email}</div>
              </Td>
              <Td className="text-right tabular-nums">{organizations}</Td>
              <Td className="text-muted-foreground hidden md:table-cell">{timeAgo(user.createdAt)}</Td>
              <Td className="text-right">
                {user.id !== session.user.id && (
                  <ActionButton
                    action={togglePlatformAdminAction.bind(null, user.id)}
                    size="sm"
                    variant="ghost"
                    successMessage="Updated"
                  >
                    {user.isPlatformAdmin ? "Revoke admin" : "Make admin"}
                  </ActionButton>
                )}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Card>
  );
}
