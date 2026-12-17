"use server";

import { and, eq, gt, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { parseForm, type ActionState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { getUserOrganizations, requireUser } from "@/lib/auth/dal";
import { createSession, destroySession, getSession, setActiveOrganization } from "@/lib/auth/session";
import { hashPassword, sha256, verifyPassword } from "@/lib/crypto";
import { db } from "@/lib/db";
import { invitations, memberships, ssoConnections, users } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { countUsers, createOrganizationFor, findUserByEmail } from "@/lib/organizations";
import { rateLimit } from "@/lib/rate-limit";
import { findConnectionsForEmail } from "@/lib/sso";
import { passwordLoginAllowed, safeNext, SSO_ERRORS } from "@/lib/sso-policy";
import { emailSchema, loginSchema, passwordSchema, signupSchema } from "@/lib/validation";

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? "local";
}

export async function loginAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(loginSchema, formData);
  if (!parsed.success) return parsed.state;
  const { email, password, next } = parsed.data;

  if (!rateLimit(`login:${await clientIp()}:${email}`, 10, 15 * 60_000)) {
    return { error: "Too many attempts. Please wait a few minutes and try again." };
  }
  const user = await findUserByEmail(email);
  // Always run a hash comparison to keep timing uniform for unknown e-mails.
  const valid = await verifyPassword(
    password,
    user?.passwordHash ?? "scrypt$131072$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAA",
  );
  if (!user || !valid) return { error: "Invalid email or password." };

  // Workspaces that enforce single sign-on refuse passwords, except break-glass admins.
  const policies = await db
    .select({
      role: memberships.role,
      localLoginAllowed: memberships.localLoginAllowed,
      enabled: ssoConnections.enabled,
      enforced: ssoConnections.enforced,
      breakGlass: ssoConnections.breakGlass,
    })
    .from(memberships)
    .leftJoin(ssoConnections, eq(ssoConnections.organizationId, memberships.organizationId))
    .where(eq(memberships.userId, user.id));
  const allowed = passwordLoginAllowed(
    policies.map((p) => ({
      role: p.role,
      localLoginAllowed: p.localLoginAllowed,
      sso: p.enabled === null ? null : { enabled: p.enabled, enforced: p.enforced!, breakGlass: p.breakGlass! },
    })),
  );
  if (!allowed) {
    await audit({ organizationId: null, actorId: user.id, action: "user.login.password-refused" });
    return { error: SSO_ERRORS["password-disabled"] };
  }

  const orgs = await getUserOrganizations(user.id);
  await createSession(user.id, orgs[0]?.id ?? null);
  await audit({ organizationId: orgs[0]?.id ?? null, actorId: user.id, action: "user.login" });
  redirect(safeNext(next));
}

const ssoSchema = z.object({ email: emailSchema, next: z.string().optional() });

/** "Sign in with SSO": finds the workspace whose identity provider handles this e-mail domain. */
export async function ssoSignInAction(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!env.ssoAvailable) return { error: SSO_ERRORS.unavailable };
  const parsed = parseForm(ssoSchema, formData);
  if (!parsed.success) return parsed.state;
  if (!rateLimit(`sso:${await clientIp()}`, 30, 15 * 60_000)) {
    return { error: "Too many attempts. Please wait a few minutes and try again." };
  }
  const connections = await findConnectionsForEmail(parsed.data.email);
  if (connections.length === 0) return { error: SSO_ERRORS["no-connection"] };
  if (connections.length > 1) return { error: SSO_ERRORS.ambiguous };
  const params = new URLSearchParams({ c: connections[0].id, next: safeNext(parsed.data.next) });
  redirect(`/api/auth/oidc/start?${params}`);
}

export async function signupAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const firstUser = (await countUsers()) === 0;
  if (!firstUser && !env.allowSignup) return { error: "Sign-up is disabled on this instance." };

  const parsed = parseForm(signupSchema, formData);
  if (!parsed.success) return parsed.state;
  const { name, email, password, organization } = parsed.data;

  if (!rateLimit(`signup:${await clientIp()}`, 5, 60 * 60_000)) {
    return { error: "Too many sign-ups from this network. Try again later." };
  }
  if (await findUserByEmail(email)) {
    return { fieldErrors: { email: ["An account with this email already exists"] }, error: "Email already in use." };
  }

  const [user] = await db
    .insert(users)
    .values({ name, email, passwordHash: await hashPassword(password), isPlatformAdmin: firstUser })
    .returning();
  const org = await createOrganizationFor(user.id, organization);
  await createSession(user.id, org.id);
  await audit({ organizationId: org.id, actorId: user.id, action: firstUser ? "instance.setup" : "user.signup" });
  redirect("/dashboard?welcome=1");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

export async function switchOrganizationAction(organizationId: string) {
  const session = await requireUser();
  const orgs = await getUserOrganizations(session.user.id);
  if (!orgs.some((o) => o.id === organizationId)) return;
  await setActiveOrganization(organizationId);
  redirect("/dashboard");
}

const newOrgSchema = z.object({ name: z.string().trim().min(1, "Required").max(80) });

export async function createOrganizationAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireUser();
  const parsed = parseForm(newOrgSchema, formData);
  if (!parsed.success) return parsed.state;
  const org = await createOrganizationFor(session.user.id, parsed.data.name);
  await setActiveOrganization(org.id);
  await audit({ organizationId: org.id, actorId: session.user.id, action: "organization.create" });
  redirect("/dashboard");
}

const acceptSchema = z.object({
  token: z.string().min(10),
  name: z.string().trim().max(80).optional(),
  password: z.string().optional(),
});

export async function acceptInvitationAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(acceptSchema, formData);
  if (!parsed.success) return parsed.state;
  const { token, name, password } = parsed.data;

  const [invite] = await db
    .select()
    .from(invitations)
    .where(and(eq(invitations.tokenHash, sha256(token)), isNull(invitations.acceptedAt), gt(invitations.expiresAt, new Date())))
    .limit(1);
  if (!invite) return { error: "This invitation is invalid or has expired." };

  const session = await getSession();
  let userId = session?.user.id;

  if (!userId) {
    const existing = await findUserByEmail(invite.email);
    if (existing) return { error: "An account already exists for this email. Sign in first, then open the link again." };
    if (!name) return { fieldErrors: { name: ["Required"] }, error: "Please fill in your name." };
    const pw = passwordSchema.safeParse(password);
    if (!pw.success) return { fieldErrors: { password: [pw.error.issues[0].message] }, error: "Choose a stronger password." };
    const [user] = await db
      .insert(users)
      .values({ name, email: invite.email, passwordHash: await hashPassword(pw.data) })
      .returning();
    userId = user.id;
  }

  await db.transaction(async (tx) => {
    await tx
      .insert(memberships)
      .values({ organizationId: invite.organizationId, userId: userId!, role: invite.role })
      .onConflictDoNothing();
    await tx.update(invitations).set({ acceptedAt: new Date() }).where(eq(invitations.id, invite.id));
  });

  if (session) await setActiveOrganization(invite.organizationId);
  else await createSession(userId, invite.organizationId);
  await audit({ organizationId: invite.organizationId, actorId: userId, action: "member.join", target: invite.email });
  redirect("/dashboard");
}
