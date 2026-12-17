"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseForm, type ActionState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { memberships, ssoConnections, userIdentities } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { discover, getConnectionForOrganization, normalizeIssuer, sealSecret } from "@/lib/sso";
import { isValidDomain, normalizeDomains } from "@/lib/sso-policy";
import { isUuid } from "@/lib/utils";

const PATH = "/settings/sso";

const connectionSchema = z.object({
  issuer: z
    .string()
    .trim()
    .url("Enter the issuer URL")
    .refine((v) => v.startsWith("https://") || (env.JALON_OIDC_ALLOW_HTTP && v.startsWith("http://")), "Use an https:// URL"),
  clientId: z.string().trim().min(1, "Required").max(300),
  clientSecret: z.string().trim().max(1000).optional(),
  allowedDomains: z
    .string()
    .transform(normalizeDomains)
    .refine((d) => d.length > 0, "Add at least one e-mail domain")
    .refine((d) => d.every(isValidDomain), "One of the domains is not valid"),
  defaultRole: z.enum(["member", "admin"]).default("member"),
  enabled: z
    .string()
    .optional()
    .transform((v) => v === "on" || v === "true"),
});

/** Creates or updates the workspace's identity provider, after checking that it answers. */
export async function saveSsoConnectionAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireRole("admin");
  if (!env.ssoAvailable) return { error: "Set JALON_SECRET_KEY on the server to enable single sign-on." };
  const parsed = parseForm(connectionSchema, formData);
  if (!parsed.success) return parsed.state;
  const { issuer, clientId, clientSecret, allowedDomains, defaultRole, enabled } = parsed.data;
  const existing = await getConnectionForOrganization(ctx.org.id);
  if (!existing && !clientSecret) return { fieldErrors: { clientSecret: ["Required"] } };

  // Check the provider before saving: discovery fails on a wrong issuer or an unreachable host.
  try {
    await discover(issuer, clientId, clientSecret || "placeholder");
  } catch {
    return { fieldErrors: { issuer: ["This provider could not be reached or is not an OpenID Connect issuer"] } };
  }

  const values = {
    issuer: normalizeIssuer(issuer),
    clientId,
    allowedDomains,
    defaultRole,
    enabled,
    updatedAt: new Date(),
    ...(clientSecret ? { clientSecretEnc: sealSecret(clientSecret) } : {}),
  };
  if (existing) {
    await db.update(ssoConnections).set(values).where(eq(ssoConnections.id, existing.id));
  } else {
    await db.insert(ssoConnections).values({ ...values, organizationId: ctx.org.id, clientSecretEnc: sealSecret(clientSecret!) });
  }
  await audit({
    organizationId: ctx.org.id,
    actorId: ctx.user.id,
    action: existing ? "sso.connection.update" : "sso.connection.create",
    target: values.issuer,
    metadata: { allowedDomains, defaultRole, enabled, secretChanged: Boolean(clientSecret) },
  });
  revalidatePath(PATH);
  return { ok: true, message: existing ? "Single sign-on updated" : "Single sign-on configured" };
}

/** Makes SSO mandatory. Only an admin who already signed in through it can turn it on, so nobody locks themselves out. */
export async function setSsoEnforcedAction(enforced: boolean): Promise<ActionState> {
  const ctx = await requireRole("admin");
  const connection = await getConnectionForOrganization(ctx.org.id);
  if (!connection) return { error: "Configure single sign-on first." };
  if (enforced) {
    if (!connection.enabled) return { error: "Enable single sign-on before making it mandatory." };
    const [proof] = await db
      .select({ id: userIdentities.id })
      .from(userIdentities)
      .where(and(eq(userIdentities.connectionId, connection.id), eq(userIdentities.userId, ctx.user.id)))
      .limit(1);
    if (!proof) return { error: "Sign in once with SSO yourself before making it mandatory." };
  }
  await db.update(ssoConnections).set({ enforced, updatedAt: new Date() }).where(eq(ssoConnections.id, connection.id));
  await audit({ organizationId: ctx.org.id, actorId: ctx.user.id, action: enforced ? "sso.enforce.on" : "sso.enforce.off" });
  revalidatePath(PATH);
  return { ok: true, message: enforced ? "Single sign-on is now mandatory" : "Passwords work again" };
}

/** Break-glass: lets the admins flagged below keep their password while SSO is mandatory. Off by default. */
export async function setBreakGlassAction(breakGlass: boolean): Promise<ActionState> {
  const ctx = await requireRole("admin");
  const connection = await getConnectionForOrganization(ctx.org.id);
  if (!connection) return { error: "Configure single sign-on first." };
  await db.update(ssoConnections).set({ breakGlass, updatedAt: new Date() }).where(eq(ssoConnections.id, connection.id));
  await audit({
    organizationId: ctx.org.id,
    actorId: ctx.user.id,
    action: breakGlass ? "sso.break-glass.on" : "sso.break-glass.off",
  });
  revalidatePath(PATH);
  return { ok: true, message: breakGlass ? "Emergency password access enabled" : "Emergency password access disabled" };
}

/** Flags an owner or admin for emergency password access. */
export async function setLocalLoginAction(userId: string, allowed: boolean): Promise<ActionState> {
  const ctx = await requireRole("admin");
  if (!isUuid(userId)) return { error: "Member not found." };
  const updated = await db
    .update(memberships)
    .set({ localLoginAllowed: allowed })
    .where(
      and(
        eq(memberships.organizationId, ctx.org.id),
        eq(memberships.userId, userId),
        inArray(memberships.role, ["owner", "admin"]),
      ),
    )
    .returning({ userId: memberships.userId });
  if (!updated.length) return { error: "Only owners and admins can keep a password." };
  await audit({
    organizationId: ctx.org.id,
    actorId: ctx.user.id,
    action: allowed ? "sso.break-glass.grant" : "sso.break-glass.revoke",
    target: userId,
  });
  revalidatePath(PATH);
  return { ok: true };
}

/** Removes the provider and the links to it. Accounts and passwords are kept. */
export async function deleteSsoConnectionAction() {
  const ctx = await requireRole("owner");
  const connection = await getConnectionForOrganization(ctx.org.id);
  if (!connection) return;
  await db.delete(ssoConnections).where(eq(ssoConnections.id, connection.id));
  await audit({ organizationId: ctx.org.id, actorId: ctx.user.id, action: "sso.connection.delete", target: connection.issuer });
  revalidatePath(PATH);
}
