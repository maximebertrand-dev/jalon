import { CalendarRange, Timer, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { deleteSprintAction } from "@/actions/projects";
import { ConfirmButton } from "@/components/confirm-button";
import { Badge, Card, EmptyState } from "@/components/ui/primitives";
import { hasRole } from "@/lib/auth/dal";
import { requireProject } from "@/lib/project-context";
import { listSprints } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { NewSprintForm, SprintControls } from "./sprint-ui";

export const metadata: Metadata = { title: "Sprints" };

const fmt = (d: string | null) =>
  d ? new Date(`${d}T00:00:00`).toLocaleDateString("en", { month: "short", day: "numeric" }) : "—";

export default async function SprintsPage({ params }: PageProps<"/projects/[key]/sprints">) {
  const { key } = await params;
  const { project, role } = await requireProject(key);
  const sprints = await listSprints(project.id);

  return (
    <div className="mx-auto grid max-w-4xl gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-muted-foreground text-sm">
          Plan work in time-boxed iterations. Completing a sprint moves unfinished tickets to the next planned sprint.
        </p>
        <NewSprintForm projectId={project.id} suggestedName={`Sprint ${sprints.length + 1}`} />
      </div>

      {sprints.length === 0 ? (
        <EmptyState
          icon={<Timer />}
          title="No sprint yet"
          description="Create a sprint, pull tickets into it and start it to focus the board."
        />
      ) : (
        <div className="grid gap-3">
          {sprints.map((s) => (
            <Card key={s.id} className={cn("p-5", s.status === "active" && "border-primary/40 ring-ring/10 ring-4")}>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/projects/${project.key}?sprint=${s.id}`} className="hover:text-primary font-semibold">
                      {s.name}
                    </Link>
                    {s.status === "active" && <Badge tone="success">Active</Badge>}
                    {s.status === "planned" && <Badge>Planned</Badge>}
                    {s.status === "completed" && <Badge tone="primary">Completed</Badge>}
                  </div>
                  <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-3 text-sm">
                    <span className="inline-flex items-center gap-1">
                      <CalendarRange className="size-3.5" /> {fmt(s.startDate)} → {fmt(s.endDate)}
                    </span>
                    {s.goal && <span className="truncate">· {s.goal}</span>}
                  </div>
                </div>
                <div className="w-full sm:w-56">
                  <div className="text-muted-foreground mb-1 flex justify-between text-xs tabular-nums">
                    <span>
                      {s.progress.done}/{s.progress.total} tickets
                    </span>
                    <span>
                      {s.progress.pointsDone}/{s.progress.points} pts
                    </span>
                  </div>
                  <div className="bg-muted h-2 overflow-hidden rounded-full">
                    <div className="bg-success h-full rounded-full transition-all" style={{ width: `${s.progress.percent}%` }} />
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <SprintControls projectId={project.id} sprintId={s.id} status={s.status} />
                  {hasRole(role, "admin") && s.status !== "active" && (
                    <ConfirmButton
                      action={deleteSprintAction.bind(null, project.id, s.id)}
                      title={`Delete ${s.name}?`}
                      description="Its tickets are kept and moved back to the backlog."
                      size="icon-sm"
                      variant="ghost"
                    >
                      <Trash2 />
                    </ConfirmButton>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
