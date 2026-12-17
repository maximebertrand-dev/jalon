"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseForm, type ActionState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { requireOrg, requireRole, requireUser } from "@/lib/auth/dal";
import { destroySession } from "@/lib/auth/session";
import { hashPassword, randomToken, sha256, verifyPassword } from "@/lib/crypto";
import { db } from "@/lib/db";
import { apiKeys, invitations, memberships, organizations, sessions, users, type Role } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { sendEmail } from "@/lib/mail";
import { apiKeySchema, inviteSchema, organizationSchema, passwordChangeSchema, profileSchema } from "@/lib/validation";

// --- Organization -----------------------------------------------------------

export async function updateOrganizationAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireRole("admin");
  const parsed = parseForm(organizationSchema, formData);
  if (!parsed.success) return parsed.state;
  const [taken] = await db
    .select({ id: organizations.id })
    .from(organizations)
    .where(and(eq(organizations.slug, parsed.data.slug), ne(organizations.id, ctx.org.id)));
  if (taken) return { fieldErrors: { slug: ["This slug is already used"] } };
  await db.update(organizations).set(parsed.data).where(eq(organizations.id, ctx.org.id));
  await audit({ organizationId: ctx.org.id, actorId: ctx.user.id, action: "organization.update", metadata: parsed.data });
  revalidatePath("/", "layout");
  return { ok: true, message: "Organization updated" };
}

export async function deleteOrganizationAction() {
  const ctx = await requireRole("owner");
  await db.delete(organizations).where(eq(organizations.id, ctx.org.id));
  redirect("/dashboard");
}

// --- Members ----------------------------------------------------------------

export async function inviteMemberAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireRole("admin");
  const parsed = parseForm(inviteSchema, formData);
  if (!parsed.success) return parsed.state;

  const [already] = await db
    .select({ id: users.id })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.organizationId, ctx.org.id), sql`lower(${users.email}) = ${parsed.data.email}`));
  if (already) return { fieldErrors: { email: ["Already a member of this organization"] } };

  const token = randomToken();
  await db.insert(invitations).values({
    organizationId: ctx.org.id,
    email: parsed.data.email,
    role: parsed.data.role,
    tokenHash: sha256(token),
    invitedById: ctx.user.id,
    expiresAt: new Date(Date.now() + 7 * 86_400_000),
  });
  const link = `${env.JALON_PUBLIC_URL}/invite/${token}`;
  await sendEmail(
    parsed.data.email,
    `${ctx.user.name} invited you to ${ctx.org.name} on Jalon`,
    `You've been invited to join ${ctx.org.name} on Jalon.\n\nAccept the invitation: ${link}\n\nThis link expires in 7 days.`,
  ).catch((err) => console.warn("[invite] email failed", err));
  await audit({ organizationId: ctx.org.id, actorId: ctx.user.id, action: "member.invite", target: parsed.data.email });
  revalidatePath("/settings/members");
  return { ok: true, message: `Invitation sent to ${parsed.data.email}`, data: { link } };
}

export async function revokeInvitationAction(id: string) {
  const ctx = await requireRole("admin");
  await db.delete(invitations).where(and(eq(invitations.id, id), eq(invitations.organizationId, ctx.org.id)));
  revalidatePath("/settings/members");
}

export async function changeMemberRoleAction(userId: string, role: Role) {
  const ctx = await requireRole("owner");
  if (userId === ctx.user.id) return;
  await db
    .update(memberships)
    .set({ role })
    .where(and(eq(memberships.organizationId, ctx.org.id), eq(memberships.userId, userId)));
  await audit({ organizationId: ctx.org.id, actorId: ctx.user.id, action: "member.role", target: userId, metadata: { role } });
  revalidatePath("/settings/members");
}

export async function removeMemberAction(userId: string) {
  const ctx = await requireRole("admin");
  const [target] = await db
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(eq(memberships.organizationId, ctx.org.id), eq(memberships.userId, userId)));
  if (!target || target.role === "owner" || userId === ctx.user.id) return;
  await db.delete(memberships).where(and(eq(memberships.organizationId, ctx.org.id), eq(memberships.userId, userId)));
  await audit({ organizationId: ctx.org.id, actorId: ctx.user.id, action: "member.remove", target: userId });
  revalidatePath("/settings/members");
}

export async function leaveOrganizationAction() {
  const ctx = await requireOrg();
  if (ctx.role === "owner") return;
  await db.delete(memberships).where(and(eq(memberships.organizationId, ctx.org.id), eq(memberships.userId, ctx.user.id)));
  redirect("/dashboard");
}

// --- API keys ---------------------------------------------------------------

export async function createApiKeyAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireRole("admin");
  const parsed = parseForm(apiKeySchema, formData);
  if (!parsed.success) return parsed.state;
  const secret = `jl_${randomToken(24)}`;
  await db.insert(apiKeys).values({
    organizationId: ctx.org.id,
    name: parsed.data.name,
    prefix: secret.slice(0, 10),
    keyHash: sha256(secret),
    createdById: ctx.user.id,
  });
  await audit({ organizationId: ctx.org.id, actorId: ctx.user.id, action: "api_key.create", target: parsed.data.name });
  revalidatePath("/settings/api-keys");
  return { ok: true, message: "API key created", data: { secret } };
}

export async function revokeApiKeyAction(id: string) {
  const ctx = await requireRole("admin");
  await db.delete(apiKeys).where(and(eq(apiKeys.id, id), eq(apiKeys.organizationId, ctx.org.id)));
  await audit({ organizationId: ctx.org.id, actorId: ctx.user.id, action: "api_key.revoke", target: id });
  revalidatePath("/settings/api-keys");
}

// --- Account ----------------------------------------------------------------

export async function updateProfileAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireUser();
  const parsed = parseForm(profileSchema, formData);
  if (!parsed.success) return parsed.state;
  await db.update(users).set({ name: parsed.data.name }).where(eq(users.id, session.user.id));
  revalidatePath("/", "layout");
  return { ok: true, message: "Profile updated" };
}

export async function changePasswordAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireUser();
  const parsed = parseForm(passwordChangeSchema, formData);
  if (!parsed.success) return parsed.state;
  const [user] = await db.select().from(users).where(eq(users.id, session.user.id));
  if (!user.passwordHash || !(await verifyPassword(parsed.data.current, user.passwordHash))) {
    return { fieldErrors: { current: ["Incorrect password"] } };
  }
  await db
    .update(users)
    .set({ passwordHash: await hashPassword(parsed.data.password) })
    .where(eq(users.id, user.id));
  // Sign out every other device.
  await db.delete(sessions).where(and(eq(sessions.userId, user.id), ne(sessions.id, session.sessionId)));
  return { ok: true, message: "Password changed. Other sessions were signed out." };
}

export async function deleteAccountAction() {
  const session = await requireUser();
  const owned = await db
    .select({ id: memberships.organizationId })
    .from(memberships)
    .where(and(eq(memberships.userId, session.user.id), eq(memberships.role, "owner")));
  // Organizations the user owns alone are deleted with the account.
  for (const { id } of owned) {
    const [{ owners }] = await db
      .select({ owners: sql<number>`count(*)::int` })
      .from(memberships)
      .where(and(eq(memberships.organizationId, id), eq(memberships.role, "owner")));
    if (owners <= 1) await db.delete(organizations).where(eq(organizations.id, id));
  }
  await destroySession();
  await db.delete(users).where(eq(users.id, session.user.id));
  redirect("/");
}
