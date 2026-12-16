import { Trash2 } from "lucide-react";
import type { Metadata } from "next";
import { deleteOrganizationAsAdminAction } from "@/actions/admin";
import { ConfirmButton } from "@/components/confirm-button";
import { Card, Table, Td, Th } from "@/components/ui/primitives";
import { listAllOrganizations } from "@/lib/queries";
import { timeAgo } from "@/lib/utils";

export const metadata: Metadata = { title: "Workspaces · Admin" };

export default async function AdminOrganizationsPage() {
  const orgs = await listAllOrganizations();
  return (
    <Card>
      <Table>
        <thead>
          <tr>
            <Th>Workspace</Th>
            <Th className="text-right">Members</Th>
            <Th className="text-right">Projects</Th>
            <Th className="hidden md:table-cell">Created</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {orgs.map(({ org, members, projects }) => (
            <tr key={org.id}>
              <Td>
                <div className="font-medium">{org.name}</div>
                <div className="text-muted-foreground font-mono text-xs">{org.slug}</div>
              </Td>
              <Td className="text-right tabular-nums">{members}</Td>
              <Td className="text-right tabular-nums">{projects}</Td>
              <Td className="text-muted-foreground hidden md:table-cell">{timeAgo(org.createdAt)}</Td>
              <Td className="text-right">
                <ConfirmButton
                  action={deleteOrganizationAsAdminAction.bind(null, org.id)}
                  title={`Delete ${org.name}?`}
                  description="All of its projects and tickets will be permanently deleted."
                  size="icon-sm"
                  variant="ghost"
                >
                  <Trash2 />
                </ConfirmButton>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Card>
  );
}
