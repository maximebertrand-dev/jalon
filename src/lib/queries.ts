import "server-only";
import { and, asc, desc, eq, gte, ilike, inArray, isNull, notInArray, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/lib/db";
import {
  apiKeys,
  auditLogs,
  comments,
  integrations,
  invitations,
  labels,
  memberships,
  organizations,
  projects,
  sprints,
  ticketActivity,
  ticketLabels,
  tickets,
  users,
  type TicketPriority,
  type TicketStatus,
  type TicketType,
} from "@/lib/db/schema";
import { OPEN_STATUSES, sprintProgress } from "@/lib/tickets";
import { isUuid } from "@/lib/utils";

const assignee = alias(users, "assignee");
const reporter = alias(users, "reporter");

// --- People -----------------------------------------------------------------

export function listOrgPeople(organizationId: string) {
  return db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.organizationId, organizationId))
    .orderBy(asc(users.name));
}

export type Person = Awaited<ReturnType<typeof listOrgPeople>>[number];

// --- Projects ---------------------------------------------------------------

export async function listProjects(organizationId: string, includeArchived = false) {
  const rows = await db
    .select({
      project: projects,
      open: sql<number>`(select count(*)::int from ${tickets} where ${tickets.projectId} = ${projects.id} and ${tickets.status} in ('backlog','todo','in_progress','in_review'))`,
      done: sql<number>`(select count(*)::int from ${tickets} where ${tickets.projectId} = ${projects.id} and ${tickets.status} = 'done')`,
      urgent: sql<number>`(select count(*)::int from ${tickets} where ${tickets.projectId} = ${projects.id} and ${tickets.priority} = 'urgent' and ${tickets.status} in ('backlog','todo','in_progress','in_review'))`,
      leadName: users.name,
    })
    .from(projects)
    .leftJoin(users, eq(users.id, projects.leadId))
    .where(and(eq(projects.organizationId, organizationId), includeArchived ? undefined : isNull(projects.archivedAt)))
    .orderBy(asc(projects.name));
  return rows;
}

export async function getProjectByKey(organizationId: string, key: string) {
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.organizationId, organizationId), eq(projects.key, key.toUpperCase())))
    .limit(1);
  return project ?? null;
}

export function listLabels(projectId: string) {
  return db.select().from(labels).where(eq(labels.projectId, projectId)).orderBy(asc(labels.name));
}

export async function listSprints(projectId: string) {
  const rows = await db
    .select()
    .from(sprints)
    .where(eq(sprints.projectId, projectId))
    .orderBy(sql`case ${sprints.status} when 'active' then 0 when 'planned' then 1 else 2 end`, desc(sprints.createdAt));
  const stats = rows.length
    ? await db
        .select({ sprintId: tickets.sprintId, status: tickets.status, estimate: tickets.estimate })
        .from(tickets)
        .where(
          inArray(
            tickets.sprintId,
            rows.map((r) => r.id),
          ),
        )
    : [];
  return rows.map((s) => ({ ...s, progress: sprintProgress(stats.filter((t) => t.sprintId === s.id)) }));
}

export function getIntegration(projectId: string) {
  return db
    .select()
    .from(integrations)
    .where(and(eq(integrations.projectId, projectId), eq(integrations.provider, "vigie")))
    .limit(1)
    .then((r) => r[0] ?? null);
}

// --- Tickets ----------------------------------------------------------------

export type TicketFilters = {
  q?: string;
  status?: TicketStatus[];
  priority?: TicketPriority[];
  type?: TicketType[];
  assignee?: string; // uuid | "none" | "me"
  label?: string;
  sprint?: string; // uuid | "none"
  includeClosed?: boolean;
};

const ticketColumns = {
  id: tickets.id,
  number: tickets.number,
  title: tickets.title,
  type: tickets.type,
  status: tickets.status,
  priority: tickets.priority,
  estimate: tickets.estimate,
  dueDate: tickets.dueDate,
  sortOrder: tickets.sortOrder,
  sprintId: tickets.sprintId,
  externalSource: tickets.externalSource,
  updatedAt: tickets.updatedAt,
  createdAt: tickets.createdAt,
  assigneeId: tickets.assigneeId,
  assigneeName: assignee.name,
};

async function withLabels<T extends { id: string }>(rows: T[]) {
  if (!rows.length) return rows.map((r) => ({ ...r, labels: [] as { id: string; name: string; color: string }[] }));
  const links = await db
    .select({ ticketId: ticketLabels.ticketId, id: labels.id, name: labels.name, color: labels.color })
    .from(ticketLabels)
    .innerJoin(labels, eq(labels.id, ticketLabels.labelId))
    .where(
      inArray(
        ticketLabels.ticketId,
        rows.map((r) => r.id),
      ),
    );
  return rows.map((r) => ({
    ...r,
    labels: links.filter((l) => l.ticketId === r.id).map(({ id, name, color }) => ({ id, name, color })),
  }));
}

export async function listTickets(projectId: string, filters: TicketFilters, currentUserId: string) {
  const where: (SQL | undefined)[] = [eq(tickets.projectId, projectId)];
  if (filters.q) {
    const n = Number(filters.q.replace(/^[A-Za-z0-9]+-/, ""));
    where.push(or(ilike(tickets.title, `%${filters.q}%`), Number.isInteger(n) && n > 0 ? eq(tickets.number, n) : undefined));
  }
  if (filters.status?.length) where.push(inArray(tickets.status, filters.status));
  else if (!filters.includeClosed) where.push(notInArray(tickets.status, ["cancelled"]));
  if (filters.priority?.length) where.push(inArray(tickets.priority, filters.priority));
  if (filters.type?.length) where.push(inArray(tickets.type, filters.type));
  if (filters.assignee === "none") where.push(isNull(tickets.assigneeId));
  else if (filters.assignee === "me") where.push(eq(tickets.assigneeId, currentUserId));
  else if (filters.assignee && isUuid(filters.assignee)) where.push(eq(tickets.assigneeId, filters.assignee));
  if (filters.sprint === "none") where.push(isNull(tickets.sprintId));
  else if (filters.sprint && isUuid(filters.sprint)) where.push(eq(tickets.sprintId, filters.sprint));
  if (filters.label && isUuid(filters.label)) {
    where.push(
      sql`exists (select 1 from ${ticketLabels} where ${ticketLabels.ticketId} = ${tickets.id} and ${ticketLabels.labelId} = ${filters.label})`,
    );
  }

  const rows = await db
    .select(ticketColumns)
    .from(tickets)
    .leftJoin(assignee, eq(assignee.id, tickets.assigneeId))
    .where(and(...where))
    .orderBy(
      sql`case ${tickets.priority} when 'urgent' then 0 when 'high' then 1 when 'medium' then 2 when 'low' then 3 else 4 end`,
      desc(tickets.updatedAt),
    )
    .limit(500);
  return withLabels(rows);
}

export type TicketRow = Awaited<ReturnType<typeof listTickets>>[number];

export async function listBoardTickets(projectId: string, sprintId: string | null) {
  const rows = await db
    .select(ticketColumns)
    .from(tickets)
    .leftJoin(assignee, eq(assignee.id, tickets.assigneeId))
    .where(
      and(
        eq(tickets.projectId, projectId),
        inArray(tickets.status, ["todo", "in_progress", "in_review", "done"]),
        sprintId ? eq(tickets.sprintId, sprintId) : undefined,
        // Keep the Done column focused on recent work.
        or(notInArray(tickets.status, ["done"]), gte(tickets.completedAt, sql`now() - interval '14 days'`)),
      ),
    )
    .orderBy(asc(tickets.sortOrder))
    .limit(1000);
  return withLabels(rows);
}

export async function getTicket(organizationId: string, key: string, number: number) {
  const [row] = await db
    .select({
      ticket: tickets,
      project: { id: projects.id, key: projects.key, name: projects.name, color: projects.color },
      assigneeName: assignee.name,
      reporterName: reporter.name,
    })
    .from(tickets)
    .innerJoin(projects, eq(projects.id, tickets.projectId))
    .leftJoin(assignee, eq(assignee.id, tickets.assigneeId))
    .leftJoin(reporter, eq(reporter.id, tickets.reporterId))
    .where(and(eq(projects.organizationId, organizationId), eq(projects.key, key), eq(tickets.number, number)))
    .limit(1);
  if (!row) return null;

  const [labelRows, commentRows, activityRows] = await Promise.all([
    db
      .select({ id: labels.id })
      .from(ticketLabels)
      .innerJoin(labels, eq(labels.id, ticketLabels.labelId))
      .where(eq(ticketLabels.ticketId, row.ticket.id)),
    db
      .select({ comment: comments, authorName: users.name })
      .from(comments)
      .leftJoin(users, eq(users.id, comments.authorId))
      .where(eq(comments.ticketId, row.ticket.id))
      .orderBy(asc(comments.createdAt)),
    db
      .select({ activity: ticketActivity, actorName: users.name })
      .from(ticketActivity)
      .leftJoin(users, eq(users.id, ticketActivity.actorId))
      .where(eq(ticketActivity.ticketId, row.ticket.id))
      .orderBy(asc(ticketActivity.createdAt)),
  ]);
  return { ...row, labelIds: labelRows.map((l) => l.id), comments: commentRows, activity: activityRows };
}

/** Ticket ownership check for mutations: returns the ticket only if it belongs to the organization. */
export async function getOwnedTicket(organizationId: string, ticketId: string) {
  if (!isUuid(ticketId)) return null;
  const [row] = await db
    .select({ ticket: tickets, projectKey: projects.key })
    .from(tickets)
    .innerJoin(projects, eq(projects.id, tickets.projectId))
    .where(and(eq(tickets.id, ticketId), eq(projects.organizationId, organizationId)))
    .limit(1);
  return row ?? null;
}

// --- Dashboard --------------------------------------------------------------

export async function getMyWork(organizationId: string, userId: string) {
  const [mine, recent, counts] = await Promise.all([
    db
      .select({ ...ticketColumns, projectKey: projects.key, projectColor: projects.color })
      .from(tickets)
      .innerJoin(projects, eq(projects.id, tickets.projectId))
      .leftJoin(assignee, eq(assignee.id, tickets.assigneeId))
      .where(
        and(eq(projects.organizationId, organizationId), eq(tickets.assigneeId, userId), inArray(tickets.status, OPEN_STATUSES)),
      )
      .orderBy(
        sql`case ${tickets.priority} when 'urgent' then 0 when 'high' then 1 when 'medium' then 2 when 'low' then 3 else 4 end`,
        asc(tickets.dueDate),
      )
      .limit(50),
    db
      .select({
        activity: ticketActivity,
        actorName: users.name,
        ticketNumber: tickets.number,
        ticketTitle: tickets.title,
        projectKey: projects.key,
      })
      .from(ticketActivity)
      .innerJoin(tickets, eq(tickets.id, ticketActivity.ticketId))
      .innerJoin(projects, eq(projects.id, tickets.projectId))
      .leftJoin(users, eq(users.id, ticketActivity.actorId))
      .where(eq(projects.organizationId, organizationId))
      .orderBy(desc(ticketActivity.createdAt))
      .limit(15),
    db
      .select({
        open: sql<number>`count(*) filter (where ${tickets.status} in ('backlog','todo','in_progress','in_review'))::int`,
        inProgress: sql<number>`count(*) filter (where ${tickets.status} = 'in_progress')::int`,
        doneWeek: sql<number>`count(*) filter (where ${tickets.status} = 'done' and ${tickets.completedAt} > now() - interval '7 days')::int`,
        overdue: sql<number>`count(*) filter (where ${tickets.status} not in ('done','cancelled') and ${tickets.dueDate} < current_date)::int`,
        incidents: sql<number>`count(*) filter (where ${tickets.type} = 'incident' and ${tickets.status} not in ('done','cancelled'))::int`,
      })
      .from(tickets)
      .innerJoin(projects, eq(projects.id, tickets.projectId))
      .where(eq(projects.organizationId, organizationId)),
  ]);
  return { mine, recent, counts: counts[0] };
}

// --- Settings ---------------------------------------------------------------

export async function listMembers(organizationId: string) {
  const [members, pending] = await Promise.all([
    db
      .select({ id: users.id, name: users.name, email: users.email, role: memberships.role, joinedAt: memberships.createdAt })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.organizationId, organizationId))
      .orderBy(asc(users.name)),
    db
      .select()
      .from(invitations)
      .where(
        and(
          eq(invitations.organizationId, organizationId),
          isNull(invitations.acceptedAt),
          gte(invitations.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(invitations.createdAt)),
  ]);
  return { members, pending };
}

export function listApiKeys(organizationId: string) {
  return db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      prefix: apiKeys.prefix,
      lastUsedAt: apiKeys.lastUsedAt,
      createdAt: apiKeys.createdAt,
    })
    .from(apiKeys)
    .where(eq(apiKeys.organizationId, organizationId))
    .orderBy(desc(apiKeys.createdAt));
}

export function listAuditLogs(organizationId: string) {
  return db
    .select({ log: auditLogs, actorName: users.name, actorEmail: users.email })
    .from(auditLogs)
    .leftJoin(users, eq(users.id, auditLogs.actorId))
    .where(eq(auditLogs.organizationId, organizationId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(200);
}

// --- Platform admin (back office) -------------------------------------------

export async function getPlatformOverview() {
  const [counts] = await db
    .select({
      users: sql<number>`(select count(*)::int from ${users})`,
      organizations: sql<number>`(select count(*)::int from ${organizations})`,
      projects: sql<number>`(select count(*)::int from ${projects})`,
      tickets: sql<number>`(select count(*)::int from ${tickets})`,
      ticketsWeek: sql<number>`(select count(*)::int from ${tickets} where ${tickets.createdAt} > now() - interval '7 days')`,
      integrations: sql<number>`(select count(*)::int from ${integrations})`,
    })
    .from(sql`(select 1) as _`);
  const signups = await db.execute<{ day: string; count: number }>(sql`
    SELECT to_char(d, 'YYYY-MM-DD') AS day, count(u.id)::int AS count
      FROM generate_series(current_date - 29, current_date, interval '1 day') d
      LEFT JOIN users u ON u.created_at::date = d::date
     GROUP BY d ORDER BY d`);
  return { counts, signups: signups.rows };
}

export function listAllOrganizations() {
  return db
    .select({
      org: organizations,
      members: sql<number>`(select count(*)::int from ${memberships} where ${memberships.organizationId} = ${organizations.id})`,
      projects: sql<number>`(select count(*)::int from ${projects} where ${projects.organizationId} = ${organizations.id})`,
    })
    .from(organizations)
    .orderBy(desc(organizations.createdAt))
    .limit(500);
}

export function listAllUsers() {
  return db
    .select({
      user: {
        id: users.id,
        name: users.name,
        email: users.email,
        isPlatformAdmin: users.isPlatformAdmin,
        createdAt: users.createdAt,
      },
      organizations: sql<number>`(select count(*)::int from ${memberships} where ${memberships.userId} = ${users.id})`,
    })
    .from(users)
    .orderBy(desc(users.createdAt))
    .limit(500);
}

export async function getSystemInfo() {
  const { rows } = await db.execute<{ version: string; size: string; tickets: number }>(sql`
    SELECT current_setting('server_version') AS version,
           pg_size_pretty(pg_database_size(current_database())) AS size,
           (SELECT count(*)::int FROM tickets) AS tickets`);
  return { database: rows[0] };
}
