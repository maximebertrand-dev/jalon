"use server";

import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { parseForm, type ActionState } from "@/lib/action";
import { requireRole, type OrgContext } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { milestones, projects, swotItems, type SwotQuadrant } from "@/lib/db/schema";
import { SWOT_META, SWOT_QUADRANTS } from "@/lib/planning";
import { createTicket } from "@/lib/ticket-service";
import { isUuid } from "@/lib/utils";
import { milestoneSchema, swotItemSchema } from "@/lib/validation";

async function ownedProject(ctx: OrgContext, projectId: string) {
  if (!isUuid(projectId)) return null;
  const [project] = await db
    .select({ id: projects.id, key: projects.key })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.organizationId, ctx.org.id)));
  return project ?? null;
}

// --- Milestones -------------------------------------------------------------

export async function createMilestoneAction(projectId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireRole("member");
  const project = await ownedProject(ctx, projectId);
  if (!project) return { error: "Project not found." };
  const parsed = parseForm(milestoneSchema, formData);
  if (!parsed.success) return parsed.state;
  await db.insert(milestones).values({ ...parsed.data, projectId });
  revalidatePath(`/projects/${project.key}`, "layout");
  return { ok: true, message: "Milestone added" };
}

export async function updateMilestoneAction(
  projectId: string,
  milestoneId: string,
  _: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await requireRole("member");
  const project = await ownedProject(ctx, projectId);
  if (!project || !isUuid(milestoneId)) return { error: "Milestone not found." };
  const parsed = parseForm(milestoneSchema, formData);
  if (!parsed.success) return parsed.state;
  await db
    .update(milestones)
    .set(parsed.data)
    .where(and(eq(milestones.id, milestoneId), eq(milestones.projectId, projectId)));
  revalidatePath(`/projects/${project.key}`, "layout");
  return { ok: true, message: "Milestone saved" };
}

/** Moving a milestone diamond on the Gantt chart. */
export async function moveMilestoneAction(projectId: string, milestoneId: string, date: string): Promise<ActionState> {
  const ctx = await requireRole("member");
  const project = await ownedProject(ctx, projectId);
  if (!project || !isUuid(milestoneId) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Invalid move." };
  await db
    .update(milestones)
    .set({ date })
    .where(and(eq(milestones.id, milestoneId), eq(milestones.projectId, projectId)));
  revalidatePath(`/projects/${project.key}`, "layout");
  return { ok: true };
}

export async function deleteMilestoneAction(projectId: string, milestoneId: string) {
  const ctx = await requireRole("member");
  const project = await ownedProject(ctx, projectId);
  if (!project || !isUuid(milestoneId)) return;
  // Tickets keep existing: their milestone is cleared by the foreign key.
  await db.delete(milestones).where(and(eq(milestones.id, milestoneId), eq(milestones.projectId, projectId)));
  revalidatePath(`/projects/${project.key}`, "layout");
}

// --- SWOT -------------------------------------------------------------------

async function ownedItem(ctx: OrgContext, itemId: string) {
  if (!isUuid(itemId)) return null;
  const [row] = await db
    .select({ item: swotItems, projectKey: projects.key })
    .from(swotItems)
    .innerJoin(projects, eq(projects.id, swotItems.projectId))
    .where(and(eq(swotItems.id, itemId), eq(projects.organizationId, ctx.org.id)));
  return row ?? null;
}

async function nextSortOrder(projectId: string, quadrant: SwotQuadrant) {
  const [last] = await db
    .select({ sortOrder: swotItems.sortOrder })
    .from(swotItems)
    .where(and(eq(swotItems.projectId, projectId), eq(swotItems.quadrant, quadrant)))
    .orderBy(desc(swotItems.sortOrder))
    .limit(1);
  return (last?.sortOrder ?? 0) + 1000;
}

export async function addSwotItemAction(projectId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireRole("member");
  const project = await ownedProject(ctx, projectId);
  if (!project) return { error: "Project not found." };
  const parsed = parseForm(swotItemSchema, formData);
  if (!parsed.success) return parsed.state;
  await db.insert(swotItems).values({
    ...parsed.data,
    projectId,
    createdById: ctx.user.id,
    sortOrder: await nextSortOrder(projectId, parsed.data.quadrant),
  });
  revalidatePath(`/projects/${project.key}/swot`);
  return { ok: true };
}

export async function updateSwotItemAction(itemId: string, body: string): Promise<ActionState> {
  const ctx = await requireRole("member");
  const owned = await ownedItem(ctx, itemId);
  if (!owned) return { error: "Item not found." };
  const parsed = swotItemSchema.shape.body.safeParse(body);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid text" };
  await db.update(swotItems).set({ body: parsed.data }).where(eq(swotItems.id, itemId));
  revalidatePath(`/projects/${owned.projectKey}/swot`);
  return { ok: true };
}

export async function moveSwotItemAction(itemId: string, quadrant: string): Promise<ActionState> {
  const ctx = await requireRole("member");
  const owned = await ownedItem(ctx, itemId);
  if (!owned || !SWOT_QUADRANTS.includes(quadrant as SwotQuadrant)) return { error: "Invalid move." };
  const target = quadrant as SwotQuadrant;
  await db
    .update(swotItems)
    .set({ quadrant: target, sortOrder: await nextSortOrder(owned.item.projectId, target) })
    .where(eq(swotItems.id, itemId));
  revalidatePath(`/projects/${owned.projectKey}/swot`);
  return { ok: true, message: `Moved to ${SWOT_META[target].label}` };
}

export async function deleteSwotItemAction(itemId: string): Promise<ActionState> {
  const ctx = await requireRole("member");
  const owned = await ownedItem(ctx, itemId);
  if (!owned) return { error: "Item not found." };
  await db.delete(swotItems).where(eq(swotItems.id, itemId));
  revalidatePath(`/projects/${owned.projectKey}/swot`);
  return { ok: true };
}

/** Turns a weakness or a threat into work: creates a backlog ticket and links it to the item. */
export async function swotItemToTicketAction(itemId: string): Promise<ActionState> {
  const ctx = await requireRole("member");
  const owned = await ownedItem(ctx, itemId);
  if (!owned) return { error: "Item not found." };
  if (owned.item.ticketId) return { error: "This item already has a ticket." };
  const meta = SWOT_META[owned.item.quadrant];
  const ticket = await createTicket(
    {
      projectId: owned.item.projectId,
      title: owned.item.body.slice(0, 200),
      status: "backlog",
      type: owned.item.quadrant === "threat" ? "story" : "task",
      description: `From the project's SWOT analysis (${meta.label.toLowerCase()}):\n\n> ${owned.item.body}`,
    },
    { id: ctx.user.id },
  );
  await db.update(swotItems).set({ ticketId: ticket.id }).where(eq(swotItems.id, itemId));
  revalidatePath(`/projects/${owned.projectKey}`, "layout");
  const ref = `${owned.projectKey}-${ticket.number}`;
  return { ok: true, message: `${ref} created in the backlog`, data: { ref } };
}
