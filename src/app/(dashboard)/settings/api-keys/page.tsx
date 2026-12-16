import { Trash2 } from "lucide-react";
import type { Metadata } from "next";
import { revokeApiKeyAction } from "@/actions/settings";
import { ConfirmButton } from "@/components/confirm-button";
import { CopyField } from "@/components/copy-field";
import { Card, CardBody, CardHeader, Table, Td, Th } from "@/components/ui/primitives";
import { hasRole, requireOrg } from "@/lib/auth/dal";
import { env } from "@/lib/env";
import { listApiKeys } from "@/lib/queries";
import { timeAgo } from "@/lib/utils";
import { ApiKeyForm } from "../settings-forms";

export const metadata: Metadata = { title: "API keys" };

export default async function ApiKeysPage() {
  const ctx = await requireOrg();
  const keys = await listApiKeys(ctx.org.id);
  const canManage = hasRole(ctx.role, "admin");

  return (
    <div className="grid gap-6">
      {canManage && (
        <Card>
          <CardHeader title="Create an API key" description="Automate Jalon from CI/CD, chatops or scripts with the REST API." />
          <CardBody className="grid gap-5">
            <ApiKeyForm />
            <div className="grid gap-1.5">
              <p className="text-muted-foreground text-xs">Example</p>
              <CopyField value={`curl -H "Authorization: Bearer $JALON_API_KEY" ${env.JALON_PUBLIC_URL}/api/v1/tickets`} />
            </div>
          </CardBody>
        </Card>
      )}
      <Card>
        <CardHeader title="Active keys" />
        {keys.length === 0 ? (
          <CardBody className="text-muted-foreground text-sm">No API keys yet.</CardBody>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Key</Th>
                <Th className="hidden sm:table-cell">Last used</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => (
                <tr key={k.id}>
                  <Td className="font-medium">{k.name}</Td>
                  <Td className="text-muted-foreground font-mono text-xs">{k.prefix}…</Td>
                  <Td className="text-muted-foreground hidden sm:table-cell">{timeAgo(k.lastUsedAt)}</Td>
                  <Td className="text-right">
                    {canManage && (
                      <ConfirmButton
                        action={revokeApiKeyAction.bind(null, k.id)}
                        title={`Revoke "${k.name}"?`}
                        description="Integrations using this key will stop working immediately."
                        confirmLabel="Revoke"
                        size="icon-sm"
                        variant="ghost"
                      >
                        <Trash2 />
                      </ConfirmButton>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
