import { and, eq, inArray } from "drizzle-orm";
import { KeyRound, ShieldAlert, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import { deleteSsoConnectionAction } from "@/actions/sso";
import { ConfirmButton } from "@/components/confirm-button";
import { CopyField } from "@/components/copy-field";
import { Badge, Card, CardBody, CardHeader, EmptyState } from "@/components/ui/primitives";
import { hasRole, requireOrg } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { memberships, userIdentities, users } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { callbackUrl, getConnectionForOrganization } from "@/lib/sso";
import { BreakGlassSwitch, ConnectionForm, EnforceSwitch, LocalLoginSwitch } from "./sso-ui";

export const metadata: Metadata = { title: "Single sign-on" };

export default async function SsoSettingsPage() {
  const ctx = await requireOrg();
  const canManage = hasRole(ctx.role, "admin");

  if (!env.ssoAvailable) {
    return (
      <EmptyState
        icon={<KeyRound />}
        title="Single sign-on is not enabled on this server"
        description="Set JALON_SECRET_KEY (a random string of at least 32 characters) and restart Jalon. It encrypts your identity provider's secret."
      />
    );
  }

  const connection = await getConnectionForOrganization(ctx.org.id);
  const admins = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: memberships.role,
      localLoginAllowed: memberships.localLoginAllowed,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.organizationId, ctx.org.id), inArray(memberships.role, ["owner", "admin"])));
  const signedInWithSso = connection
    ? Boolean(
        (
          await db
            .select({ id: userIdentities.id })
            .from(userIdentities)
            .where(and(eq(userIdentities.connectionId, connection.id), eq(userIdentities.userId, ctx.user.id)))
            .limit(1)
        )[0],
      )
    : false;

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader
          title="Identity provider"
          description="Let your team sign in with Keycloak, Google Workspace, Microsoft Entra ID or any OpenID Connect provider."
          action={
            connection && (
              <Badge tone={connection.enabled ? "success" : "neutral"}>{connection.enabled ? "Active" : "Disabled"}</Badge>
            )
          }
        />
        <CardBody className="grid gap-5">
          <div className="grid gap-1.5">
            <p className="text-sm font-medium">Redirect URI to register at your provider</p>
            <CopyField value={callbackUrl()} />
            <p className="text-muted-foreground text-xs">
              Create a confidential web client with the authorization code flow, scopes openid, email and profile.
            </p>
          </div>
          {connection && (
            <div className="grid gap-1.5">
              <p className="text-sm font-medium">Direct sign-in link</p>
              <CopyField value={`${env.JALON_PUBLIC_URL.replace(/\/+$/, "")}/api/auth/oidc/start?c=${connection.id}`} />
              <p className="text-muted-foreground text-xs">
                Share it with your team or add it to your intranet: it opens your provider without asking for an e-mail.
              </p>
            </div>
          )}
          <ConnectionForm
            connection={
              connection && {
                issuer: connection.issuer,
                clientId: connection.clientId,
                allowedDomains: connection.allowedDomains,
                defaultRole: connection.defaultRole,
                enabled: connection.enabled,
              }
            }
            disabled={!canManage}
          />
        </CardBody>
      </Card>

      {connection && (
        <Card>
          <CardHeader title="Policy" />
          <CardBody className="grid gap-5">
            <div className="flex items-start justify-between gap-6">
              <div>
                <p className="font-medium">Require single sign-on</p>
                <p className="text-muted-foreground text-sm">
                  Members can no longer sign in with a password.
                  {!signedInWithSso && " Sign in once with SSO yourself to turn this on, so you cannot lock yourself out."}
                </p>
              </div>
              <EnforceSwitch checked={connection.enforced} disabled={!canManage || (!connection.enforced && !signedInWithSso)} />
            </div>

            <div className="border-warning/40 bg-warning/8 grid gap-4 rounded-xl border p-4">
              <div className="flex items-start justify-between gap-6">
                <div className="flex gap-3">
                  <ShieldAlert className="text-warning mt-0.5 size-5 shrink-0" />
                  <div>
                    <p className="font-medium">Emergency password access</p>
                    <p className="text-muted-foreground text-sm">
                      Off by default. When on, the owners and admins selected below keep their password while SSO is required, to
                      get back in if the identity provider fails. Every change is recorded in the audit log.
                    </p>
                  </div>
                </div>
                <BreakGlassSwitch checked={connection.breakGlass} disabled={!canManage} />
              </div>
              {connection.breakGlass && (
                <ul className="bg-card divide-y rounded-lg border">
                  {admins.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
                      <span className="min-w-0">
                        <span className="font-medium">{a.name}</span>{" "}
                        <span className="text-muted-foreground">
                          {a.email} · {a.role}
                        </span>
                      </span>
                      <LocalLoginSwitch userId={a.id} name={a.name} checked={a.localLoginAllowed} disabled={!canManage} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardBody>
        </Card>
      )}

      {connection && ctx.role === "owner" && (
        <div className="flex justify-end">
          <ConfirmButton
            action={deleteSsoConnectionAction}
            title="Remove single sign-on?"
            description="People keep their accounts and workspaces. Those created through SSO have no password and cannot sign in until single sign-on is configured again."
            confirmLabel="Remove"
            size="sm"
          >
            <Trash2 /> Remove single sign-on
          </ConfirmButton>
        </div>
      )}
    </div>
  );
}
