import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { memberships, organizations, users } from "@/lib/db/schema";
import { randomToken } from "@/lib/crypto";
import { slugify } from "@/lib/utils";

export async function uniqueOrgSlug(name: string): Promise<string> {
  const base = slugify(name) || "workspace";
  for (let i = 0; i < 5; i++) {
    const candidate =
      i === 0
        ? base
        : `${base}-${randomToken(3)
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "")}`;
    const [taken] = await db.select({ id: organizations.id }).from(organizations).where(eq(organizations.slug, candidate));
    if (!taken) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export async function createOrganizationFor(userId: string, name: string) {
  const slug = await uniqueOrgSlug(name);
  return db.transaction(async (tx) => {
    const [org] = await tx.insert(organizations).values({ name, slug }).returning();
    await tx.insert(memberships).values({ organizationId: org.id, userId, role: "owner" });
    return org;
  });
}

export async function countUsers(): Promise<number> {
  const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(users);
  return row.count;
}

export async function findUserByEmail(email: string) {
  const [user] = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${email.toLowerCase()}`)
    .limit(1);
  return user ?? null;
}
