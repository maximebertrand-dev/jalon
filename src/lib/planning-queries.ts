import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { milestones, sprints, swotItems, tickets, users } from "@/lib/db/schema";

// Read models for the planning views (Gantt, agile reports, SWOT). Callers resolve the project through
// `requireProject()` first, so every query here is already scoped to the active workspace.

export async function listMilestones(projectId: string) {
  return db
    .select({
      milestone: milestones,
      total: sql<number>`count(${tickets.id}) filter (where ${tickets.status} <> 'cancelled')::int`,
      done: sql<number>`count(${tickets.id}) filter (where ${tickets.status} = 'done')::int`,
    })
    .from(milestones)
    .leftJoin(tickets, eq(tickets.milestoneId, milestones.id))
    .where(eq(milestones.projectId, projectId))
    .groupBy(milestones.id)
    .orderBy(asc(milestones.date));
}

export type MilestoneRow = Awaited<ReturnType<typeof listMilestones>>[number];

/** Everything the Gantt chart draws: open tickets plus those finished in the last 90 days, sprints and milestones. */
export async function getTimeline(projectId: string) {
  const [rows, sprintRows, milestoneRows] = await Promise.all([
    db
      .select({
        id: tickets.id,
        number: tickets.number,
        title: tickets.title,
        type: tickets.type,
        status: tickets.status,
        priority: tickets.priority,
        estimate: tickets.estimate,
        startDate: tickets.startDate,
        dueDate: tickets.dueDate,
        sprintId: tickets.sprintId,
        milestoneId: tickets.milestoneId,
        assigneeName: users.name,
      })
      .from(tickets)
      .leftJoin(users, eq(users.id, tickets.assigneeId))
      .where(
        and(
          eq(tickets.projectId, projectId),
          ne(tickets.status, "cancelled"),
          sql`(${tickets.status} <> 'done' or ${tickets.completedAt} > now() - interval '90 days')`,
        ),
      )
      .orderBy(sql`coalesce(${tickets.startDate}, ${tickets.dueDate}) asc nulls last`, asc(tickets.number))
      .limit(500),
    db
      .select({
        id: sprints.id,
        name: sprints.name,
        status: sprints.status,
        startDate: sprints.startDate,
        endDate: sprints.endDate,
      })
      .from(sprints)
      .where(eq(sprints.projectId, projectId))
      .orderBy(asc(sprints.startDate)),
    listMilestones(projectId),
  ]);
  return { tickets: rows, sprints: sprintRows, milestones: milestoneRows };
}

export type TimelineData = Awaited<ReturnType<typeof getTimeline>>;
export type TimelineTicket = TimelineData["tickets"][number];

/** Inputs of the agile reports: sprint burndown, velocity and flow metrics. */
export async function getAgileReport(projectId: string) {
  const sprintRows = await db
    .select()
    .from(sprints)
    .where(eq(sprints.projectId, projectId))
    .orderBy(sql`case ${sprints.status} when 'active' then 0 when 'planned' then 1 else 2 end`, desc(sprints.startDate));
  const active = sprintRows.find((s) => s.status === "active") ?? null;
  const completed = sprintRows
    .filter((s) => s.status === "completed")
    .sort((a, b) => (a.completedAt?.getTime() ?? 0) - (b.completedAt?.getTime() ?? 0))
    .slice(-8);

  const [activeTickets, velocityRows, finished, wip] = await Promise.all([
    active
      ? db
          .select({ status: tickets.status, estimate: tickets.estimate, completedAt: tickets.completedAt })
          .from(tickets)
          .where(eq(tickets.sprintId, active.id))
      : Promise.resolve([]),
    completed.length
      ? db
          .select({
            sprintId: tickets.sprintId,
            points: sql<number>`coalesce(sum(${tickets.estimate}), 0)::int`,
            count: sql<number>`count(*)::int`,
          })
          .from(tickets)
          .where(
            and(
              inArray(
                tickets.sprintId,
                completed.map((s) => s.id),
              ),
              eq(tickets.status, "done"),
            ),
          )
          .groupBy(tickets.sprintId)
      : Promise.resolve([]),
    db
      .select({ createdAt: tickets.createdAt, completedAt: tickets.completedAt })
      .from(tickets)
      .where(
        and(
          eq(tickets.projectId, projectId),
          eq(tickets.status, "done"),
          isNotNull(tickets.completedAt),
          gte(tickets.completedAt, sql`now() - interval '30 days'`),
        ),
      ),
    db
      .select({
        inProgress: sql<number>`count(*) filter (where ${tickets.status} in ('in_progress','in_review'))::int`,
        open: sql<number>`count(*) filter (where ${tickets.status} in ('backlog','todo','in_progress','in_review'))::int`,
      })
      .from(tickets)
      .where(eq(tickets.projectId, projectId)),
  ]);

  const velocity = completed.map((s) => {
    const row = velocityRows.find((v) => v.sprintId === s.id);
    return { id: s.id, name: s.name, points: row?.points ?? 0, tickets: row?.count ?? 0 };
  });
  return { active, activeTickets, velocity, finished, wip: wip[0] };
}

export async function listSwotItems(projectId: string) {
  return db
    .select({
      id: swotItems.id,
      quadrant: swotItems.quadrant,
      body: swotItems.body,
      ticketId: swotItems.ticketId,
      ticketNumber: tickets.number,
      ticketStatus: tickets.status,
      authorName: users.name,
    })
    .from(swotItems)
    .leftJoin(tickets, eq(tickets.id, swotItems.ticketId))
    .leftJoin(users, eq(users.id, swotItems.createdById))
    .where(eq(swotItems.projectId, projectId))
    .orderBy(asc(swotItems.sortOrder), asc(swotItems.createdAt));
}

export type SwotRow = Awaited<ReturnType<typeof listSwotItems>>[number];
