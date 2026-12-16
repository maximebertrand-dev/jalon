import { FolderKanban, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { hasRole, requireOrg } from "@/lib/auth/dal";
import { listProjects } from "@/lib/queries";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage() {
  const ctx = await requireOrg();
  const rows = await listProjects(ctx.org.id, true);
  const canCreate = hasRole(ctx.role, "admin");
  const action = canCreate ? (
    <Button asChild>
      <Link href="/projects/new">
        <Plus /> New project
      </Link>
    </Button>
  ) : null;

  return (
    <>
      <PageHeader title="Projects" description={`${rows.length} project(s) in ${ctx.org.name}`} actions={action} />
      {rows.length === 0 ? (
        <EmptyState
          icon={<FolderKanban />}
          title="Create your first project"
          description="Projects hold tickets, sprints and labels. Each one gets a short key like WEB."
          action={action ?? undefined}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ project, open, done, urgent, leadName }) => {
            const total = open + done;
            const pct = total ? Math.round((done / total) * 100) : 0;
            return (
              <Link key={project.id} href={`/projects/${project.key}`} className="group">
                <Card className="h-full p-5 transition group-hover:-translate-y-0.5 group-hover:shadow-lg">
                  <div className="flex items-start gap-3">
                    <span
                      className="flex size-10 shrink-0 items-center justify-center rounded-xl font-mono text-[11px] font-bold text-white"
                      style={{ background: project.color }}
                    >
                      {project.key}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h2 className="group-hover:text-primary truncate font-semibold">{project.name}</h2>
                        {project.archivedAt && <Badge tone="warning">Archived</Badge>}
                      </div>
                      <p className="text-muted-foreground line-clamp-2 text-sm">{project.description ?? "No description"}</p>
                    </div>
                  </div>
                  <div className="mt-5">
                    <div className="text-muted-foreground mb-1.5 flex justify-between text-xs tabular-nums">
                      <span>
                        {open} open · {done} done
                        {urgent > 0 && <span className="text-danger ml-1 font-medium">· {urgent} urgent</span>}
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <div className="bg-muted h-1.5 overflow-hidden rounded-full">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: project.color }} />
                    </div>
                  </div>
                  <p className="text-muted-foreground mt-3 text-xs">{leadName ? `Lead: ${leadName}` : "No lead"}</p>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
