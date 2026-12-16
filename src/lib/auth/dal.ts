import "server-only";
import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";
import { memberships, organizations, type Role } from "@/lib/db/schema";
import { getSession } from "./session";

const ROLE_RANK: Record<Role, number> = { member: 0, admin: 1, owner: 2 };

export function hasRole(role: Role, minimum: Role) {
  return ROLE_RANK[role] >= ROLE_RANK[minimum];
}

export class ForbiddenError extends Error {
  constructor(message = "You don't have permission to do that.") {
    super(message);
  }
}

export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

export const getUserOrganizations = cache(async (userId: string) => {
  return db
    .select({
      id: organizations.id,
      name: organizations.name,
      slug: organizations.slug,
      role: memberships.role,
    })
    .from(memberships)
    .innerJoin(organizations, eq(organizations.id, memberships.organizationId))
    .where(eq(memberships.userId, userId))
    .orderBy(asc(organizations.name));
});

/**
 * Resolves the user and their active organization. Every tenant-scoped query
 * must go through this so that data is always filtered by `org.id`.
 */
export const requireOrg = cache(async () => {
  const session = await requireUser();
  const orgs = await getUserOrganizations(session.user.id);
  if (orgs.length === 0) redirect("/onboarding");
  const org = orgs.find((o) => o.id === session.activeOrganizationId) ?? orgs[0];
  return {
    user: session.user,
    org,
    orgs,
    role: org.role,
  };
});

export type OrgContext = Awaited<ReturnType<typeof requireOrg>>;

export async function requireRole(minimum: Role) {
  const ctx = await requireOrg();
  if (!hasRole(ctx.role, minimum)) throw new ForbiddenError();
  return ctx;
}

export async function requirePlatformAdmin() {
  const session = await requireUser();
  if (!session.user.isPlatformAdmin) redirect("/dashboard");
  return session;
}
