import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  labels,
  milestones,
  projects,
  sprints,
  ticketActivity,
  ticketLabels,
  tickets,
  users,
  type Ticket,
  type TicketPriority,
  type TicketStatus,
  type TicketType,
} from "@/lib/db/schema";
import { CLOSED_STATUSES } from "@/lib/tickets";
import type { TicketField } from "@/lib/validation";

export type Actor = { id: string | null; label?: string };

export type NewTicket = {
  projectId: string;
  title: string;
  description?: string | null;
  type?: TicketType;
  status?: TicketStatus;
  priority?: TicketPriority;
  assigneeId?: string | null;
  sprintId?: string | null;
  milestoneId?: string | null;
  estimate?: number | null;
  startDate?: string | null;
  dueDate?: string | null;
  externalSource?: string | null;
  externalId?: string | null;
  externalUrl?: string | null;
};

/**
 * Creates a ticket with the next per-project number. The counter increment and
 * the insert share a transaction, so concurrent creations never collide.
 */
export async function createTicket(input: NewTicket, actor: Actor): Promise<Ticket & { key: string }> {
  return db.transaction(async (tx) => {
    const [project] = await tx
      .update(projects)
      .set({ ticketCounter: sql`${projects.ticketCounter} + 1` })
      .where(eq(projects.id, input.projectId))
      .returning({ key: projects.key, number: projects.ticketCounter });
    const status = input.status ?? "todo";
    const [last] = await tx
      .select({ sortOrder: tickets.sortOrder })
      .from(tickets)
      .where(and(eq(tickets.projectId, input.projectId), eq(tickets.status, status)))
      .orderBy(desc(tickets.sortOrder))
      .limit(1);
    const [ticket] = await tx
      .insert(tickets)
      .values({
        ...input,
        status,
        number: project.number,
        reporterId: actor.id,
        sortOrder: (last?.sortOrder ?? 0) + 1000,
        completedAt: CLOSED_STATUSES.includes(status) ? new Date() : null,
      })
      .returning();
    await tx.insert(ticketActivity).values({
      ticketId: ticket.id,
      actorId: actor.id,
      actorLabel: actor.label,
      field: "created",
      toValue: ticket.title,
    });
    return { ...ticket, key: project.key };
  });
}

/** Human-readable value stored in the activity log. */
async function describe(field: TicketField, value: unknown): Promise<string | null> {
  if (value === null || value === undefined) return null;
  if (field === "assigneeId") {
    const [u] = await db
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, String(value)));
    return u?.name ?? null;
  }
  if (field === "sprintId") {
    const [s] = await db
      .select({ name: sprints.name })
      .from(sprints)
      .where(eq(sprints.id, String(value)));
    return s?.name ?? null;
  }
  if (field === "milestoneId") {
    const [m] = await db
      .select({ name: milestones.name })
      .from(milestones)
      .where(eq(milestones.id, String(value)));
    return m?.name ?? null;
  }
  if (field === "description") return "updated";
  return String(value);
}

/** Current value of an editable field. Explicit mapping: no dynamic property access from user input. */
function currentValue(ticket: Ticket, field: TicketField): unknown {
  switch (field) {
    case "title":
      return ticket.title;
    case "description":
      return ticket.description;
    case "type":
      return ticket.type;
    case "status":
      return ticket.status;
    case "priority":
      return ticket.priority;
    case "assigneeId":
      return ticket.assigneeId;
    case "sprintId":
      return ticket.sprintId;
    case "milestoneId":
      return ticket.milestoneId;
    case "estimate":
      return ticket.estimate;
    case "startDate":
      return ticket.startDate;
    case "dueDate":
      return ticket.dueDate;
  }
}

/** Update for one editable field (values are validated upstream by `ticketFieldSchema`). */
function patchFor(field: TicketField, value: unknown): Partial<Ticket> {
  switch (field) {
    case "title":
      return { title: value as Ticket["title"] };
    case "description":
      return { description: value as Ticket["description"] };
    case "type":
      return { type: value as Ticket["type"] };
    case "status":
      return { status: value as Ticket["status"] };
    case "priority":
      return { priority: value as Ticket["priority"] };
    case "assigneeId":
      return { assigneeId: value as Ticket["assigneeId"] };
    case "sprintId":
      return { sprintId: value as Ticket["sprintId"] };
    case "milestoneId":
      return { milestoneId: value as Ticket["milestoneId"] };
    case "estimate":
      return { estimate: value as Ticket["estimate"] };
    case "startDate":
      return { startDate: value as Ticket["startDate"] };
    case "dueDate":
      return { dueDate: value as Ticket["dueDate"] };
  }
}

/** Updates one field, records the change in the activity log and maintains `completedAt`. */
export async function updateTicketField(ticket: Ticket, field: TicketField, value: unknown, actor: Actor) {
  const previous = currentValue(ticket, field) ?? null;
  if (previous === value) return;
  const patch: Partial<Ticket> = { ...patchFor(field, value), updatedAt: new Date() };
  if (field === "status") {
    const closed = CLOSED_STATUSES.includes(value as TicketStatus);
    patch.completedAt = closed ? (ticket.completedAt ?? new Date()) : null;
  }
  await db.update(tickets).set(patch).where(eq(tickets.id, ticket.id));
  await db.insert(ticketActivity).values({
    ticketId: ticket.id,
    actorId: actor.id,
    actorLabel: actor.label,
    field,
    fromValue: field === "description" ? null : await describe(field, previous),
    toValue: await describe(field, value),
  });
}

/** Replaces the label set of a ticket with labels that belong to its project. */
export async function setTicketLabels(ticket: Ticket, labelIds: string[], actor: Actor) {
  const valid = labelIds.length
    ? await db
        .select({ id: labels.id, name: labels.name })
        .from(labels)
        .where(and(eq(labels.projectId, ticket.projectId), inArray(labels.id, labelIds)))
    : [];
  await db.transaction(async (tx) => {
    await tx.delete(ticketLabels).where(eq(ticketLabels.ticketId, ticket.id));
    if (valid.length) await tx.insert(ticketLabels).values(valid.map((l) => ({ ticketId: ticket.id, labelId: l.id })));
    await tx.update(tickets).set({ updatedAt: new Date() }).where(eq(tickets.id, ticket.id));
    await tx.insert(ticketActivity).values({
      ticketId: ticket.id,
      actorId: actor.id,
      actorLabel: actor.label,
      field: "labels",
      toValue: valid.map((l) => l.name).join(", ") || null,
    });
  });
}
