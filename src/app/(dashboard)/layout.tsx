import { and, eq, inArray, sql } from "drizzle-orm";
import { AppShell } from "@/components/app-shell";
import { requireOrg } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { projects, tickets } from "@/lib/db/schema";
import { listProjects } from "@/lib/queries";
import { OPEN_STATUSES } from "@/lib/tickets";

export default async function DashboardLayout({ children }: LayoutProps<"/">) {
  const ctx = await requireOrg();
  const [projectRows, [{ myOpen }]] = await Promise.all([
    listProjects(ctx.org.id),
    db
      .select({ myOpen: sql<number>`count(*)::int` })
      .from(tickets)
      .innerJoin(projects, eq(projects.id, tickets.projectId))
      .where(
        and(eq(projects.organizationId, ctx.org.id), eq(tickets.assigneeId, ctx.user.id), inArray(tickets.status, OPEN_STATUSES)),
      ),
  ]);

  return (
    <AppShell
      user={ctx.user}
      org={ctx.org}
      orgs={ctx.orgs}
      myOpen={myOpen}
      projects={projectRows.map(({ project, open }) => ({ key: project.key, name: project.name, color: project.color, open }))}
    >
      {children}
    </AppShell>
  );
}
