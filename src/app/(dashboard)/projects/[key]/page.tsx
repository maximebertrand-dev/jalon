import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/primitives";
import { requireProject } from "@/lib/project-context";
import { listBoardTickets, listSprints } from "@/lib/queries";
import { cn, todayIso } from "@/lib/utils";
import { Board } from "./board";

export async function generateMetadata({ params }: PageProps<"/projects/[key]">): Promise<Metadata> {
  const { project } = await requireProject((await params).key);
  return { title: `${project.name} · Board` };
}

export default async function BoardPage({ params, searchParams }: PageProps<"/projects/[key]">) {
  const { key } = await params;
  const { sprint } = await searchParams;
  const { project, user } = await requireProject(key);
  const sprints = await listSprints(project.id);
  const active = sprints.find((s) => s.status === "active");
  const open = sprints.filter((s) => s.status !== "completed");

  // Default to the active sprint when there is one; "all" shows every open ticket.
  const selected = sprint === "all" ? null : (open.find((s) => s.id === sprint) ?? active ?? null);
  const tickets = await listBoardTickets(project.id, selected?.id ?? null);

  return (
    <>
      {open.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Sprint:</span>
          <Link
            href={`/projects/${project.key}?sprint=all`}
            className={cn(
              "hover:bg-muted rounded-full border px-3 py-1 transition",
              !selected && "border-primary bg-accent text-accent-foreground",
            )}
          >
            All tickets
          </Link>
          {open.map((s) => (
            <Link
              key={s.id}
              href={`/projects/${project.key}?sprint=${s.id}`}
              className={cn(
                "hover:bg-muted inline-flex items-center gap-2 rounded-full border px-3 py-1 transition",
                selected?.id === s.id && "border-primary bg-accent text-accent-foreground",
              )}
            >
              {s.name}
              {s.status === "active" && <Badge tone="success">Active</Badge>}
              <span className="text-muted-foreground text-xs tabular-nums">{Math.round(s.progress.percent)}%</span>
            </Link>
          ))}
        </div>
      )}
      <Board
        projectId={project.id}
        projectKey={project.key}
        tickets={tickets}
        currentUserId={user.id}
        sprintId={selected?.id ?? null}
        today={todayIso()}
      />
    </>
  );
}
