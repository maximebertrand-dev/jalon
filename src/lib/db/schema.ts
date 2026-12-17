import { sql } from "drizzle-orm";
import {
  bigserial,
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
};

export type Role = "owner" | "admin" | "member";
export type TicketType = "task" | "bug" | "story" | "incident";
export type TicketStatus = "backlog" | "todo" | "in_progress" | "in_review" | "done" | "cancelled";
export type TicketPriority = "urgent" | "high" | "medium" | "low" | "none";
export type SprintStatus = "planned" | "active" | "completed";
export type SwotQuadrant = "strength" | "weakness" | "opportunity" | "threat";

// ---------------------------------------------------------------------------
// Identity & tenancy
// ---------------------------------------------------------------------------

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    /** Null for accounts created through single sign-on: they cannot sign in with a password. */
    passwordHash: text("password_hash"),
    isPlatformAdmin: boolean("is_platform_admin").notNull().default(false),
    ...timestamps,
  },
  (t) => [uniqueIndex("users_email_idx").on(sql`lower(${t.email})`)],
);

export const organizations = pgTable("organizations", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  ...timestamps,
});

export const memberships = pgTable(
  "memberships",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").$type<Role>().notNull().default("member"),
    /** Break-glass: this admin may still sign in with a password when the workspace enforces SSO. */
    localLoginAllowed: boolean("local_login_allowed").notNull().default(false),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.organizationId, t.userId] })],
);

/** OpenID Connect provider of a workspace (Keycloak, Google, Entra ID…). One per workspace. */
export const ssoConnections = pgTable("sso_connections", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .unique()
    .references(() => organizations.id, { onDelete: "cascade" }),
  issuer: text("issuer").notNull(),
  clientId: text("client_id").notNull(),
  /** Encrypted with JALON_SECRET_KEY (AES-256-GCM). */
  clientSecretEnc: text("client_secret_enc").notNull(),
  /** E-mail domains allowed to sign in (lowercase, without "@"). */
  allowedDomains: jsonb("allowed_domains").$type<string[]>().notNull(),
  /** Role given to people created on their first SSO sign-in. */
  defaultRole: text("default_role").$type<Role>().notNull().default("member"),
  enabled: boolean("enabled").notNull().default(true),
  /** Members must sign in through SSO; passwords stop working for them. */
  enforced: boolean("enforced").notNull().default(false),
  /** When enforced, let the admins flagged local_login_allowed keep their password (off by default). */
  breakGlass: boolean("break_glass").notNull().default(false),
  ...timestamps,
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Link between a Jalon account and an identity at a provider (issuer + subject, never the e-mail). */
export const userIdentities = pgTable(
  "user_identities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => ssoConnections.id, { onDelete: "cascade" }),
    issuer: text("issuer").notNull(),
    subject: text("subject").notNull(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("user_identities_issuer_subject_idx").on(t.issuer, t.subject),
    index("user_identities_user_idx").on(t.userId),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    // SHA-256 of the opaque token stored in the cookie.
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    activeOrganizationId: uuid("active_organization_id").references(() => organizations.id, {
      onDelete: "set null",
    }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    userAgent: text("user_agent"),
    ...timestamps,
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const invitations = pgTable("invitations", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: text("role").$type<Role>().notNull().default("member"),
  tokenHash: text("token_hash").notNull().unique(),
  invitedById: uuid("invited_by_id").references(() => users.id, { onDelete: "set null" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  ...timestamps,
});

export const apiKeys = pgTable("api_keys", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  prefix: text("prefix").notNull(),
  keyHash: text("key_hash").notNull().unique(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  createdById: uuid("created_by_id").references(() => users.id, { onDelete: "set null" }),
  ...timestamps,
});

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "cascade",
    }),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    target: text("target"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    ...timestamps,
  },
  (t) => [index("audit_logs_org_created_idx").on(t.organizationId, t.createdAt)],
);

// ---------------------------------------------------------------------------
// Project management
// ---------------------------------------------------------------------------

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    /** Short uppercase key used in ticket references, e.g. WEB → WEB-42. */
    key: text("key").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    color: text("color").notNull().default("#6366f1"),
    leadId: uuid("lead_id").references(() => users.id, { onDelete: "set null" }),
    ticketCounter: integer("ticket_counter").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex("projects_org_key_idx").on(t.organizationId, t.key)],
);

export const labels = pgTable(
  "labels",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull().default("#64748b"),
  },
  (t) => [uniqueIndex("labels_project_name_idx").on(t.projectId, t.name)],
);

export const sprints = pgTable(
  "sprints",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    goal: text("goal"),
    status: text("status").$type<SprintStatus>().notNull().default("planned"),
    startDate: date("start_date", { mode: "string" }),
    endDate: date("end_date", { mode: "string" }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("sprints_project_idx").on(t.projectId)],
);

/** Dated checkpoints of a project ("jalons"), shown as diamonds on the Gantt chart. */
export const milestones = pgTable(
  "milestones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    date: date("date", { mode: "string" }).notNull(),
    ...timestamps,
  },
  (t) => [index("milestones_project_idx").on(t.projectId, t.date)],
);

export const tickets = pgTable(
  "tickets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    type: text("type").$type<TicketType>().notNull().default("task"),
    title: text("title").notNull(),
    description: text("description"),
    status: text("status").$type<TicketStatus>().notNull().default("todo"),
    priority: text("priority").$type<TicketPriority>().notNull().default("none"),
    assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
    reporterId: uuid("reporter_id").references(() => users.id, { onDelete: "set null" }),
    sprintId: uuid("sprint_id").references(() => sprints.id, { onDelete: "set null" }),
    milestoneId: uuid("milestone_id").references(() => milestones.id, { onDelete: "set null" }),
    estimate: integer("estimate"),
    /** Planned start; with `dueDate` it draws the ticket's bar on the Gantt chart. */
    startDate: date("start_date", { mode: "string" }),
    dueDate: date("due_date", { mode: "string" }),
    /** Board ordering inside a column (fractional indexing). */
    sortOrder: doublePrecision("sort_order").notNull().default(0),
    /** Set when the ticket was created by an integration, e.g. "vigie". */
    externalSource: text("external_source"),
    externalId: text("external_id"),
    externalUrl: text("external_url"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("tickets_project_number_idx").on(t.projectId, t.number),
    index("tickets_project_status_idx").on(t.projectId, t.status),
    index("tickets_assignee_idx").on(t.assigneeId),
    index("tickets_external_idx").on(t.projectId, t.externalSource, t.externalId),
  ],
);

export const ticketLabels = pgTable(
  "ticket_labels",
  {
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    labelId: uuid("label_id")
      .notNull()
      .references(() => labels.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.ticketId, t.labelId] })],
);

export const comments = pgTable(
  "comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    /** Null when posted by an integration. */
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    authorLabel: text("author_label"),
    body: text("body").notNull(),
    ...timestamps,
  },
  (t) => [index("comments_ticket_idx").on(t.ticketId, t.createdAt)],
);

export const ticketActivity = pgTable(
  "ticket_activity",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    actorLabel: text("actor_label"),
    field: text("field").notNull(),
    fromValue: text("from_value"),
    toValue: text("to_value"),
    ...timestamps,
  },
  (t) => [index("ticket_activity_ticket_idx").on(t.ticketId, t.createdAt)],
);

/** One line of a project's SWOT analysis; may be turned into a ticket. */
export const swotItems = pgTable(
  "swot_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    quadrant: text("quadrant").$type<SwotQuadrant>().notNull(),
    body: text("body").notNull(),
    sortOrder: doublePrecision("sort_order").notNull().default(0),
    ticketId: uuid("ticket_id").references(() => tickets.id, { onDelete: "set null" }),
    createdById: uuid("created_by_id").references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [index("swot_items_project_idx").on(t.projectId, t.quadrant, t.sortOrder)],
);

// ---------------------------------------------------------------------------
// Integrations
// ---------------------------------------------------------------------------

export type VigieSettings = {
  /** Base URL of the Vigie instance, used for the service health panel. */
  baseUrl?: string | null;
  /** Public status page slug shown on the project overview. */
  statusPageSlug?: string | null;
  /** Move tickets to done when Vigie reports a recovery / resolution. */
  autoClose: boolean;
  defaultAssigneeId?: string | null;
};

export const integrations = pgTable(
  "integrations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    provider: text("provider").$type<"vigie">().notNull(),
    /** SHA-256 of the secret embedded in the inbound webhook URL. */
    tokenHash: text("token_hash").notNull().unique(),
    tokenPrefix: text("token_prefix").notNull(),
    settings: jsonb("settings").$type<VigieSettings>().notNull(),
    lastEventAt: timestamp("last_event_at", { withTimezone: true }),
    lastEventKind: text("last_event_kind"),
    eventsReceived: integer("events_received").notNull().default(0),
    ...timestamps,
  },
  (t) => [uniqueIndex("integrations_project_provider_idx").on(t.projectId, t.provider)],
);

export type User = typeof users.$inferSelect;
export type Organization = typeof organizations.$inferSelect;
export type SsoConnection = typeof ssoConnections.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Ticket = typeof tickets.$inferSelect;
export type Sprint = typeof sprints.$inferSelect;
export type Milestone = typeof milestones.$inferSelect;
export type SwotItem = typeof swotItems.$inferSelect;
export type Label = typeof labels.$inferSelect;
export type Comment = typeof comments.$inferSelect;
export type Integration = typeof integrations.$inferSelect;
