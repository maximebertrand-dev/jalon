import { Archive, Plus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { requireProject } from "@/lib/project-context";
import { getIntegration } from "@/lib/queries";
import { ProjectTabs } from "./project-tabs";
import { VigieHealthBadge } from "./vigie-health";

export default async function ProjectLayout({ children, params }: LayoutProps<"/projects/[key]">) {
  const { key } = await params;
  const { project } = await requireProject(key);
  const integration = await getIntegration(project.id);
  const health = integration?.settings.baseUrl && integration.settings.statusPageSlug ? integration.settings : null;

  return (
    <>
      <div className="mb-6 border-b">
        <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="shadow-soft flex size-10 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-bold text-white"
              style={{ background: project.color }}
            >
              {project.key}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-xl font-semibold tracking-tight">{project.name}</h1>
                {project.archivedAt && (
                  <Badge tone="warning">
                    <Archive className="size-3" /> Archived
                  </Badge>
                )}
              </div>
              {project.description && <p className="text-muted-foreground truncate text-sm">{project.description}</p>}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {health && (
              <Suspense fallback={null}>
                <VigieHealthBadge baseUrl={health.baseUrl!} slug={health.statusPageSlug!} />
              </Suspense>
            )}
            <Button asChild>
              <Link href={`/projects/${project.key}/new`}>
                <Plus /> New ticket
              </Link>
            </Button>
          </div>
        </div>
        <ProjectTabs projectKey={project.key} />
      </div>
      {children}
    </>
  );
}
