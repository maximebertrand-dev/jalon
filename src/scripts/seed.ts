import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db, pool } from "@/lib/db";
import { comments, labels, memberships, organizations, projects, sprints, ticketLabels, users } from "@/lib/db/schema";
import { hashPassword } from "@/lib/crypto";
import { createTicket } from "@/lib/ticket-service";
import type { TicketPriority, TicketStatus, TicketType } from "@/lib/db/schema";

/** Creates a demo workspace with two projects, a sprint and realistic tickets: `npm run db:seed`. */
async function main() {
  const email = process.env.SEED_EMAIL ?? "demo@jalon.dev";
  const password = process.env.SEED_PASSWORD ?? "demo-password";
  if ((await db.select().from(users).where(eq(users.email, email))).length) {
    console.log(`[seed] ${email} already exists, skipping`);
    return;
  }

  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(users);
  const hash = await hashPassword(password);
  const [demo] = await db
    .insert(users)
    .values({ email, name: "Demo User", passwordHash: hash, isPlatformAdmin: count === 0 })
    .returning();
  const teammates = await db
    .insert(users)
    .values([
      { email: `ada-${randomUUID().slice(0, 6)}@jalon.dev`, name: "Ada Lovelace", passwordHash: hash },
      { email: `linus-${randomUUID().slice(0, 6)}@jalon.dev`, name: "Linus Torvalds", passwordHash: hash },
    ])
    .returning();
  const [org] = await db
    .insert(organizations)
    .values({ name: "Acme Corp", slug: `acme-${randomUUID().slice(0, 4)}` })
    .returning();
  await db
    .insert(memberships)
    .values([
      { organizationId: org.id, userId: demo.id, role: "owner" },
      ...teammates.map((u) => ({ organizationId: org.id, userId: u.id, role: "member" as const })),
    ]);
  const people = [demo, ...teammates];

  const defs = [
    { key: "WEB", name: "Website", color: "#0ea5e9", description: "Marketing site and customer portal." },
    { key: "API", name: "Platform API", color: "#8b5cf6", description: "Public REST API and integrations." },
  ];
  for (const def of defs) {
    const [project] = await db
      .insert(projects)
      .values({ ...def, organizationId: org.id, leadId: demo.id })
      .returning();
    const projectLabels = await db
      .insert(labels)
      .values(
        [
          ["frontend", "#3b82f6"],
          ["backend", "#8b5cf6"],
          ["customer", "#f97316"],
          ["performance", "#10b981"],
        ].map(([name, color]) => ({ projectId: project.id, name, color })),
      )
      .returning();
    const [sprint] = await db
      .insert(sprints)
      .values({
        projectId: project.id,
        name: "Sprint 1",
        goal: "Ship the new onboarding",
        status: "active",
        startDate: new Date(Date.now() - 4 * 86_400_000).toISOString().slice(0, 10),
        endDate: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10),
      })
      .returning();
    await db.insert(sprints).values({ projectId: project.id, name: "Sprint 2", status: "planned" });

    const tickets: [string, TicketType, TicketStatus, TicketPriority, number | null][] = [
      ["Redesign onboarding checklist", "story", "in_progress", "high", 5],
      ["Login redirect loops on Safari", "bug", "in_review", "urgent", 2],
      ["Add rate-limit headers to responses", "task", "todo", "medium", 3],
      ["Document webhook signatures", "task", "todo", "low", 1],
      ["Improve dashboard load time", "story", "todo", "high", 8],
      ["Upgrade to PostgreSQL 17", "task", "done", "medium", 3],
      ["Fix typo on pricing page", "bug", "done", "low", 1],
      ["Explore SSO with Okta", "story", "backlog", "none", null],
    ];
    for (const [i, [title, type, status, priority, estimate]] of tickets.entries()) {
      const ticket = await createTicket(
        {
          projectId: project.id,
          title,
          type,
          status,
          priority,
          estimate,
          sprintId: status === "backlog" ? null : sprint.id,
          assigneeId: people[i % people.length].id,
          description: `## Context\n\n${title} — demo ticket.\n\n## Acceptance criteria\n\n- [ ] Implemented\n- [ ] Reviewed\n- [ ] Released`,
          dueDate: i === 1 ? new Date(Date.now() - 86_400_000).toISOString().slice(0, 10) : null,
        },
        { id: demo.id },
      );
      await db.insert(ticketLabels).values({ ticketId: ticket.id, labelId: projectLabels[i % projectLabels.length].id });
      if (i < 3) {
        await db
          .insert(comments)
          .values({ ticketId: ticket.id, authorId: teammates[i % 2].id, body: "Looking into this today 👀" });
      }
    }
  }
  console.log(`[seed] done → login with ${email} / ${password}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
