"use server";

import { and, eq, inArray, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseForm, type ActionState } from "@/lib/action";
import { audit } from "@/lib/audit";
import { requireRole, type OrgContext } from "@/lib/auth/dal";
import { randomToken, sha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { integrations, labels, memberships, projects, sprints, tickets } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { isUuid } from "@/lib/utils";
import { labelSchema, projectSchema, sprintSchema, vigieSettingsSchema } from "@/lib/validation";

const DEFAULT_LABELS = [
  { name: "frontend", color: "#3b82f6" },
  { name: "backend", color: "#8b5cf6" },
  { name: "infra", color: "#64748b" },
  { name: "customer", color: "#f97316" },
];

async function ownedProject(ctx: OrgContext, projectId: string) {
  if (!isUuid(projectId)) return null;
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.organizationId, ctx.org.id)));
  return project ?? null;
}

async function isMember(ctx: OrgContext, userId: string | null) {
  if (!userId) return true;
  const [row] = await db
    .select({ id: memberships.userId })
    .from(memberships)
    .where(and(eq(memberships.organizationId, ctx.org.id), eq(memberships.userId, userId)));
  return Boolean(row);
}

// --- Projects ---------------------------------------------------------------

export async function createProjectAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireRole("admin");
  const parsed = parseForm(projectSchema, formData);
  if (!parsed.success) return parsed.state;
  if (!(await isMember(ctx, parsed.data.leadId))) return { fieldErrors: { leadId: ["Not a member"] } };
  const [taken] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.organizationId, ctx.org.id), eq(projects.key, parsed.data.key)));
  if (taken) return { fieldErrors: { key: ["This key is already used by another project"] } };

  await db.transaction(async (tx) => {
    const [project] = await tx
      .insert(projects)
      .values({ ...parsed.data, organizationId: ctx.org.id })
      .returning({ id: projects.id });
    await tx.insert(labels).values(DEFAULT_LABELS.map((l) => ({ ...l, projectId: project.id })));
  });
  await audit({ organizationId: ctx.org.id, actorId: ctx.user.id, action: "project.create", target: parsed.data.key });
  revalidatePath("/projects");
  redirect(`/projects/${parsed.data.key}`);
}

export async function updateProjectAction(projectId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireRole("admin");
  const project = await ownedProject(ctx, projectId);
  if (!project) return { error: "Project not found." };
  const parsed = parseForm(projectSchema, formData);
  if (!parsed.success) return parsed.state;
  if (!(await isMember(ctx, parsed.data.leadId))) return { fieldErrors: { leadId: ["Not a member"] } };
  const [taken] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.organizationId, ctx.org.id), eq(projects.key, parsed.data.key), ne(projects.id, projectId)));
  if (taken) return { fieldErrors: { key: ["This key is already used by another project"] } };
  await db.update(projects).set(parsed.data).where(eq(projects.id, projectId));
  await audit({ organizationId: ctx.org.id, actorId: ctx.user.id, action: "project.update", target: parsed.data.key });
  revalidatePath("/", "layout");
  if (parsed.data.key !== project.key) redirect(`/projects/${parsed.data.key}/settings`);
  return { ok: true, message: "Project saved" };
}

export async function archiveProjectAction(projectId: string) {
  const ctx = await requireRole("admin");
  const project = await ownedProject(ctx, projectId);
  if (!project) return;
  await db
    .update(projects)
    .set({ archivedAt: project.archivedAt ? null : new Date() })
    .where(eq(projects.id, projectId));
  await audit({
    organizationId: ctx.org.id,
    actorId: ctx.user.id,
    action: project.archivedAt ? "project.unarchive" : "project.archive",
    target: project.key,
  });
  revalidatePath("/", "layout");
}

export async function deleteProjectAction(projectId: string) {
  const ctx = await requireRole("owner");
  const project = await ownedProject(ctx, projectId);
  if (!project) return;
  await db.delete(projects).where(eq(projects.id, projectId));
  await audit({ organizationId: ctx.org.id, actorId: ctx.user.id, action: "project.delete", target: project.key });
  revalidatePath("/", "layout");
  redirect("/projects");
}

// --- Labels -----------------------------------------------------------------

export async function createLabelAction(projectId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireRole("member");
  const project = await ownedProject(ctx, projectId);
  if (!project) return { error: "Project not found." };
  const parsed = parseForm(labelSchema, formData);
  if (!parsed.success) return parsed.state;
  const created = await db
    .insert(labels)
    .values({ ...parsed.data, projectId })
    .onConflictDoNothing()
    .returning({ id: labels.id });
  if (!created.length) return { fieldErrors: { name: ["A label with this name exists"] } };
  revalidatePath(`/projects/${project.key}`, "layout");
  return { ok: true, message: "Label created" };
}

export async function deleteLabelAction(projectId: string, labelId: string) {
  const ctx = await requireRole("admin");
  const project = await ownedProject(ctx, projectId);
  if (!project || !isUuid(labelId)) return;
  await db.delete(labels).where(and(eq(labels.id, labelId), eq(labels.projectId, projectId)));
  revalidatePath(`/projects/${project.key}`, "layout");
}

// --- Sprints ----------------------------------------------------------------

export async function createSprintAction(projectId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireRole("member");
  const project = await ownedProject(ctx, projectId);
  if (!project) return { error: "Project not found." };
  const parsed = parseForm(sprintSchema, formData);
  if (!parsed.success) return parsed.state;
  await db.insert(sprints).values({ ...parsed.data, projectId });
  revalidatePath(`/projects/${project.key}`, "layout");
  return { ok: true, message: "Sprint created" };
}

export async function startSprintAction(projectId: string, sprintId: string): Promise<ActionState> {
  const ctx = await requireRole("member");
  const project = await ownedProject(ctx, projectId);
  if (!project || !isUuid(sprintId)) return { error: "Sprint not found." };
  const [active] = await db
    .select({ id: sprints.id })
    .from(sprints)
    .where(and(eq(sprints.projectId, projectId), eq(sprints.status, "active")));
  if (active) return { error: "Complete the active sprint before starting another one." };
  const today = new Date().toISOString().slice(0, 10);
  await db
    .update(sprints)
    .set({ status: "active", startDate: today })
    .where(and(eq(sprints.id, sprintId), eq(sprints.projectId, projectId)));
  revalidatePath(`/projects/${project.key}`, "layout");
  return { ok: true, message: "Sprint started" };
}

/** Completes a sprint and moves unfinished tickets to the next planned sprint (or the backlog). */
export async function completeSprintAction(projectId: string, sprintId: string): Promise<ActionState> {
  const ctx = await requireRole("member");
  const project = await ownedProject(ctx, projectId);
  if (!project || !isUuid(sprintId)) return { error: "Sprint not found." };
  const [next] = await db
    .select({ id: sprints.id, name: sprints.name })
    .from(sprints)
    .where(and(eq(sprints.projectId, projectId), eq(sprints.status, "planned")))
    .orderBy(sprints.createdAt)
    .limit(1);
  const moved = await db.transaction(async (tx) => {
    await tx
      .update(sprints)
      .set({ status: "completed", completedAt: new Date() })
      .where(and(eq(sprints.id, sprintId), eq(sprints.projectId, projectId)));
    return tx
      .update(tickets)
      .set({ sprintId: next?.id ?? null, updatedAt: new Date() })
      .where(and(eq(tickets.sprintId, sprintId), inArray(tickets.status, ["backlog", "todo", "in_progress", "in_review"])))
      .returning({ id: tickets.id });
  });
  revalidatePath(`/projects/${project.key}`, "layout");
  return {
    ok: true,
    message: `Sprint completed. ${moved.length} unfinished ticket(s) moved to ${next ? next.name : "the backlog"}.`,
  };
}

export async function deleteSprintAction(projectId: string, sprintId: string) {
  const ctx = await requireRole("admin");
  const project = await ownedProject(ctx, projectId);
  if (!project || !isUuid(sprintId)) return;
  await db.delete(sprints).where(and(eq(sprints.id, sprintId), eq(sprints.projectId, projectId)));
  revalidatePath(`/projects/${project.key}`, "layout");
}

// --- Vigie integration ------------------------------------------------------

/** Creates (or rotates) the inbound webhook secret. The full URL is shown once. */
export async function connectVigieAction(projectId: string): Promise<ActionState> {
  const ctx = await requireRole("admin");
  const project = await ownedProject(ctx, projectId);
  if (!project) return { error: "Project not found." };
  const token = `jlv_${randomToken(24)}`;
  await db
    .insert(integrations)
    .values({
      projectId,
      provider: "vigie",
      tokenHash: sha256(token),
      tokenPrefix: token.slice(0, 10),
      settings: { autoClose: true },
    })
    .onConflictDoUpdate({
      target: [integrations.projectId, integrations.provider],
      set: { tokenHash: sha256(token), tokenPrefix: token.slice(0, 10) },
    });
  await audit({ organizationId: ctx.org.id, actorId: ctx.user.id, action: "integration.vigie.connect", target: project.key });
  revalidatePath(`/projects/${project.key}`, "layout");
  return {
    ok: true,
    message: "Webhook URL generated",
    data: { url: `${env.JALON_PUBLIC_URL}/api/integrations/vigie/${token}` },
  };
}

export async function updateVigieSettingsAction(projectId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireRole("admin");
  const project = await ownedProject(ctx, projectId);
  if (!project) return { error: "Project not found." };
  const parsed = parseForm(vigieSettingsSchema, formData);
  if (!parsed.success) return parsed.state;
  if (!(await isMember(ctx, parsed.data.defaultAssigneeId))) return { fieldErrors: { defaultAssigneeId: ["Not a member"] } };
  const updated = await db
    .update(integrations)
    .set({ settings: { ...parsed.data, baseUrl: parsed.data.baseUrl?.replace(/\/+$/, "") ?? null } })
    .where(and(eq(integrations.projectId, projectId), eq(integrations.provider, "vigie")))
    .returning({ id: integrations.id });
  if (!updated.length) return { error: "Connect Vigie first." };
  revalidatePath(`/projects/${project.key}`, "layout");
  return { ok: true, message: "Integration settings saved" };
}

export async function disconnectVigieAction(projectId: string) {
  const ctx = await requireRole("admin");
  const project = await ownedProject(ctx, projectId);
  if (!project) return;
  await db.delete(integrations).where(and(eq(integrations.projectId, projectId), eq(integrations.provider, "vigie")));
  await audit({ organizationId: ctx.org.id, actorId: ctx.user.id, action: "integration.vigie.disconnect", target: project.key });
  revalidatePath(`/projects/${project.key}`, "layout");
}
