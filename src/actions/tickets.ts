"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseForm, type ActionState } from "@/lib/action";
import { requireOrg, requireRole, type OrgContext } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { comments, memberships, milestones, projects, sprints, tickets, type TicketStatus } from "@/lib/db/schema";
import { getOwnedTicket } from "@/lib/queries";
import { createTicket, setTicketLabels, updateTicketField } from "@/lib/ticket-service";
import { TICKET_STATUSES } from "@/lib/tickets";
import { isUuid } from "@/lib/utils";
import { commentSchema, scheduleSchema, ticketFieldSchema, ticketSchema } from "@/lib/validation";

type Refs = { assigneeId?: string | null; sprintId?: string | null; milestoneId?: string | null };

/** Rejects assignees, sprints and milestones that don't belong to the same organization / project. */
async function validateRefs(ctx: OrgContext, projectId: string, refs: Refs) {
  if (refs.assigneeId) {
    const [m] = await db
      .select({ id: memberships.userId })
      .from(memberships)
      .where(and(eq(memberships.organizationId, ctx.org.id), eq(memberships.userId, refs.assigneeId)));
    if (!m) return "Assignee is not a member of this workspace.";
  }
  if (refs.sprintId) {
    const [s] = await db
      .select({ id: sprints.id })
      .from(sprints)
      .where(and(eq(sprints.id, refs.sprintId), eq(sprints.projectId, projectId)));
    if (!s) return "Sprint does not belong to this project.";
  }
  if (refs.milestoneId) {
    const [m] = await db
      .select({ id: milestones.id })
      .from(milestones)
      .where(and(eq(milestones.id, refs.milestoneId), eq(milestones.projectId, projectId)));
    if (!m) return "Milestone does not belong to this project.";
  }
  return null;
}

export async function createTicketAction(projectId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireRole("member");
  if (!isUuid(projectId)) return { error: "Project not found." };
  const [project] = await db
    .select({ id: projects.id, key: projects.key })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.organizationId, ctx.org.id)));
  if (!project) return { error: "Project not found." };
  const parsed = parseForm(ticketSchema, formData);
  if (!parsed.success) return parsed.state;
  const invalid = await validateRefs(ctx, project.id, parsed.data);
  if (invalid) return { error: invalid };

  const ticket = await createTicket({ ...parsed.data, projectId: project.id }, { id: ctx.user.id });
  const labelIds = formData.getAll("labelIds").map(String).filter(isUuid);
  if (labelIds.length) await setTicketLabels(ticket, labelIds, { id: ctx.user.id });

  revalidatePath(`/projects/${project.key}`, "layout");
  if (formData.get("stay") === "1") {
    return { ok: true, message: `${project.key}-${ticket.number} created`, data: { ref: `${project.key}-${ticket.number}` } };
  }
  redirect(`/projects/${project.key}/tickets/${ticket.number}`);
}

/** Inline edit of a single field from the ticket page or the list. */
export async function updateTicketFieldAction(ticketId: string, field: string, value: string): Promise<ActionState> {
  const ctx = await requireRole("member");
  const owned = await getOwnedTicket(ctx.org.id, ticketId);
  if (!owned) return { error: "Ticket not found." };
  const parsed = ticketFieldSchema.safeParse({ field, value });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid value" };
  const { field: f, value: v } = parsed.data;
  if (f === "assigneeId" || f === "sprintId" || f === "milestoneId") {
    const refs: Refs = f === "assigneeId" ? { assigneeId: v } : f === "sprintId" ? { sprintId: v } : { milestoneId: v };
    const invalid = await validateRefs(ctx, owned.ticket.projectId, refs);
    if (invalid) return { error: invalid };
  }
  // Keep start <= due when only one side changes.
  const start = f === "startDate" ? v : owned.ticket.startDate;
  const due = f === "dueDate" ? v : owned.ticket.dueDate;
  if ((f === "startDate" || f === "dueDate") && start && due && start > due) {
    return {
      error: f === "startDate" ? "Start date must be on or before the due date." : "Due date must be on or after the start date.",
    };
  }
  await updateTicketField(owned.ticket, parsed.data.field, parsed.data.value, { id: ctx.user.id });
  revalidatePath(`/projects/${owned.projectKey}`, "layout");
  return { ok: true };
}

export async function setTicketLabelsAction(ticketId: string, labelIds: string[]): Promise<ActionState> {
  const ctx = await requireRole("member");
  const owned = await getOwnedTicket(ctx.org.id, ticketId);
  if (!owned) return { error: "Ticket not found." };
  await setTicketLabels(owned.ticket, labelIds.filter(isUuid), { id: ctx.user.id });
  revalidatePath(`/projects/${owned.projectKey}`, "layout");
  return { ok: true };
}

/** Gantt drag & drop: new start and due dates in one call, each change kept in the history. */
export async function scheduleTicketAction(ticketId: string, startDate: string, dueDate: string): Promise<ActionState> {
  const ctx = await requireRole("member");
  const owned = await getOwnedTicket(ctx.org.id, ticketId);
  if (!owned) return { error: "Ticket not found." };
  const parsed = scheduleSchema.safeParse({ startDate, dueDate });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid dates" };
  const actor = { id: ctx.user.id };
  await updateTicketField(owned.ticket, "startDate", parsed.data.startDate, actor);
  await updateTicketField({ ...owned.ticket, startDate: parsed.data.startDate }, "dueDate", parsed.data.dueDate, actor);
  revalidatePath(`/projects/${owned.projectKey}`, "layout");
  return { ok: true };
}

/** Board drag & drop: new column and fractional position in one call. */
export async function moveTicketAction(ticketId: string, status: string, sortOrder: number): Promise<ActionState> {
  const ctx = await requireRole("member");
  const owned = await getOwnedTicket(ctx.org.id, ticketId);
  if (!owned || !TICKET_STATUSES.includes(status as TicketStatus) || !Number.isFinite(sortOrder)) {
    return { error: "Invalid move." };
  }
  await db.update(tickets).set({ sortOrder }).where(eq(tickets.id, ticketId));
  if (owned.ticket.status !== status) {
    await updateTicketField(owned.ticket, "status", status, { id: ctx.user.id });
  }
  revalidatePath(`/projects/${owned.projectKey}`, "layout");
  return { ok: true };
}

export async function addCommentAction(ticketId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireRole("member");
  const owned = await getOwnedTicket(ctx.org.id, ticketId);
  if (!owned) return { error: "Ticket not found." };
  const parsed = parseForm(commentSchema, formData);
  if (!parsed.success) return parsed.state;
  await db.insert(comments).values({ ticketId, authorId: ctx.user.id, body: parsed.data.body });
  await db.update(tickets).set({ updatedAt: new Date() }).where(eq(tickets.id, ticketId));
  revalidatePath(`/projects/${owned.projectKey}/tickets/${owned.ticket.number}`);
  return { ok: true };
}

export async function deleteCommentAction(commentId: string) {
  const ctx = await requireOrg();
  if (!isUuid(commentId)) return;
  const [row] = await db
    .select({ comment: comments, projectKey: projects.key, number: tickets.number })
    .from(comments)
    .innerJoin(tickets, eq(tickets.id, comments.ticketId))
    .innerJoin(projects, eq(projects.id, tickets.projectId))
    .where(and(eq(comments.id, commentId), eq(projects.organizationId, ctx.org.id)));
  // Authors delete their own comments; admins can moderate.
  if (!row || (row.comment.authorId !== ctx.user.id && ctx.role === "member")) return;
  await db.delete(comments).where(eq(comments.id, commentId));
  revalidatePath(`/projects/${row.projectKey}/tickets/${row.number}`);
}

export async function deleteTicketAction(ticketId: string) {
  const ctx = await requireRole("admin");
  const owned = await getOwnedTicket(ctx.org.id, ticketId);
  if (!owned) return;
  await db.delete(tickets).where(eq(tickets.id, ticketId));
  revalidatePath(`/projects/${owned.projectKey}`, "layout");
  redirect(`/projects/${owned.projectKey}/list`);
}
