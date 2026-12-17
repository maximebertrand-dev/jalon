import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import * as oidc from "openid-client";
import { audit } from "@/lib/audit";
import { createSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { memberships, userIdentities, users } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { findUserByEmail } from "@/lib/organizations";
import { callbackUrl, getConnection, openState, providerConfig, STATE_COOKIE } from "@/lib/sso";
import { claimedEmail, decideSignIn, displayName, joinsWorkspace, type IdTokenClaims, type SsoError } from "@/lib/sso-policy";

/** GET /api/auth/oidc/callback — the identity provider sends the browser back here with an authorization code. */
export async function GET(request: Request) {
  const jar = await cookies();
  const state = openState(jar.get(STATE_COOKIE)?.value);
  jar.delete({ name: STATE_COOKIE, path: "/api/auth/oidc" });
  if (!env.ssoAvailable) redirect("/login?sso_error=unavailable");
  if (!state) redirect("/login?sso_error=expired");

  const connection = await getConnection(state.connectionId);
  if (!connection?.enabled) redirect("/login?sso_error=no-connection");

  // The token request must use the public redirect URI, not the internal address the server was reached on.
  const current = new URL(callbackUrl());
  current.search = new URL(request.url).search;

  let claims: IdTokenClaims;
  try {
    const config = await providerConfig(connection);
    const tokens = await oidc.authorizationCodeGrant(config, current, {
      pkceCodeVerifier: state.verifier,
      expectedState: state.state,
      expectedNonce: state.nonce,
      idTokenExpected: true,
    });
    const idClaims = tokens.claims();
    if (!idClaims) throw new Error("no ID token claims");
    claims = idClaims as IdTokenClaims;
  } catch (err) {
    console.error("[sso] sign-in failed:", err instanceof Error ? err.name : "unknown error");
    redirect("/login?sso_error=failed");
  }

  const email = claimedEmail(claims);
  const [identity] = await db
    .select({ userId: userIdentities.userId })
    .from(userIdentities)
    .where(and(eq(userIdentities.issuer, connection.issuer), eq(userIdentities.subject, claims.sub)))
    .limit(1);
  const existing = !identity && email ? await findUserByEmail(email) : null;
  const isMember = existing
    ? Boolean(
        (
          await db
            .select({ id: memberships.userId })
            .from(memberships)
            .where(and(eq(memberships.organizationId, connection.organizationId), eq(memberships.userId, existing.id)))
            .limit(1)
        )[0],
      )
    : false;

  const decision = decideSignIn({
    email,
    allowedDomains: connection.allowedDomains,
    identityUserId: identity?.userId ?? null,
    existingUser: existing ? { id: existing.id, isMember } : null,
  });
  if (decision.kind === "reject") {
    await audit({
      organizationId: connection.organizationId,
      actorId: null,
      action: "sso.login.rejected",
      target: email ?? claims.sub,
      metadata: { reason: decision.code },
    });
    redirect(`/login?sso_error=${decision.code satisfies SsoError}`);
  }

  const userId = await db.transaction(async (tx) => {
    let id: string;
    if (decision.kind === "create") {
      const [user] = await tx
        .insert(users)
        .values({ email: email!, name: displayName(claims, email!), passwordHash: null })
        .returning({ id: users.id });
      id = user.id;
      await tx
        .insert(memberships)
        .values({ organizationId: connection.organizationId, userId: id, role: connection.defaultRole });
    } else {
      id = decision.userId;
    }
    await tx
      .insert(userIdentities)
      .values({
        userId: id,
        connectionId: connection.id,
        issuer: connection.issuer,
        subject: claims.sub,
        lastLoginAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [userIdentities.issuer, userIdentities.subject],
        // The connection last used: proof, for "Require single sign-on", that this configuration works.
        set: { lastLoginAt: new Date(), connectionId: connection.id },
      });
    return id;
  });

  // A proven identity from an allowed domain joins the workspace (e.g. a Google account already used elsewhere);
  // otherwise it still signs in, and lands in its own workspaces.
  let [membership] = await db
    .select({ id: memberships.userId })
    .from(memberships)
    .where(and(eq(memberships.organizationId, connection.organizationId), eq(memberships.userId, userId)))
    .limit(1);
  if (!membership && joinsWorkspace(email, connection.allowedDomains)) {
    await db
      .insert(memberships)
      .values({ organizationId: connection.organizationId, userId, role: connection.defaultRole })
      .onConflictDoNothing();
    membership = { id: userId };
    await audit({
      organizationId: connection.organizationId,
      actorId: userId,
      action: "member.join",
      target: email ?? undefined,
      metadata: { via: "sso" },
    });
  }
  await createSession(userId, membership ? connection.organizationId : null);
  await audit({
    organizationId: connection.organizationId,
    actorId: userId,
    action: decision.kind === "create" ? "sso.signup" : "sso.login",
    target: email ?? undefined,
  });
  redirect(state.next);
}
