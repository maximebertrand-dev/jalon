"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { requirePlatformAdmin } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { organizations, users } from "@/lib/db/schema";

export async function togglePlatformAdminAction(userId: string) {
  const session = await requirePlatformAdmin();
  if (userId === session.user.id) return;
  const [user] = await db.select({ isPlatformAdmin: users.isPlatformAdmin }).from(users).where(eq(users.id, userId));
  if (!user) return;
  await db.update(users).set({ isPlatformAdmin: !user.isPlatformAdmin }).where(eq(users.id, userId));
  await audit({ organizationId: null, actorId: session.user.id, action: "platform.admin_toggle", target: userId });
  revalidatePath("/admin/users");
}

export async function deleteOrganizationAsAdminAction(organizationId: string) {
  const session = await requirePlatformAdmin();
  await db.delete(organizations).where(eq(organizations.id, organizationId));
  await audit({ organizationId: null, actorId: session.user.id, action: "platform.org_delete", target: organizationId });
  revalidatePath("/admin/organizations");
}
