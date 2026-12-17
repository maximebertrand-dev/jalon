import { CalendarOff } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { StatusIcon, TicketKey } from "@/components/tickets";
import { Card, CardBody } from "@/components/ui/primitives";
import { getTimeline } from "@/lib/planning-queries";
import { resolveSchedule, timelineRange, todayIso } from "@/lib/planning";
import { requireProject } from "@/lib/project-context";
import { GanttChart, type GanttGroup, type GanttSprint, type GanttTicket } from "./gantt-chart";
import { MilestonePanel, ScheduleButton } from "./milestones-ui";

export const metadata: Metadata = { title: "Gantt" };

export default async function GanttPage({ params }: PageProps<"/projects/[key]/gantt">) {
  const { key } = await params;
  const { project } = await requireProject(key);
  const data = await getTimeline(project.id);
  const today = todayIso();

  const sprintById = new Map(data.sprints.map((s) => [s.id, s]));
  const scheduled: (GanttTicket & { milestoneId: string | null })[] = [];
  const unscheduled: typeof data.tickets = [];
  for (const t of data.tickets) {
    const schedule = resolveSchedule(t, t.sprintId ? sprintById.get(t.sprintId) : null);
    if (!schedule) {
      if (t.status !== "done") unscheduled.push(t);
      continue;
    }
    scheduled.push({
      id: t.id,
      number: t.number,
      title: t.title,
      status: t.status,
      assigneeName: t.assigneeName,
      milestoneId: t.milestoneId,
      ...schedule,
    });
  }

  scheduled.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.number - b.number);

  // One group per milestone (by date), then the work that has no milestone.
  const groups: GanttGroup[] = data.milestones.map(({ milestone, done, total }) => ({
    id: milestone.id,
    name: milestone.name,
    date: milestone.date,
    done,
    total,
    tickets: scheduled.filter((t) => t.milestoneId === milestone.id),
  }));
  const loose = scheduled.filter((t) => !t.milestoneId);
  if (loose.length) groups.push({ id: "none", name: "No milestone", date: null, done: 0, total: loose.length, tickets: loose });

  const sprints: GanttSprint[] = data.sprints.flatMap((s) => {
    const schedule = resolveSchedule({ startDate: null, dueDate: null }, s);
    return schedule ? [{ id: s.id, name: s.name, status: s.status, start: schedule.start, end: schedule.end }] : [];
  });
  const range = timelineRange(
    [
      ...scheduled.flatMap((t) => [t.start, t.end]),
      ...sprints.flatMap((s) => [s.start, s.end]),
      ...data.milestones.map((m) => m.milestone.date),
    ],
    today,
  );

  return (
    <div className="grid gap-6">
      <p className="text-muted-foreground text-sm">
        Plan work over time. Drag a bar to move it, drag its edges to change its dates, or use the arrow keys. Tickets without
        dates follow their sprint.
      </p>

      <GanttChart projectId={project.id} projectKey={project.key} groups={groups} sprints={sprints} range={range} today={today} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardBody>
            <MilestonePanel
              projectId={project.id}
              today={today}
              milestones={data.milestones.map(({ milestone, done, total }) => ({ ...milestone, done, total }))}
            />
          </CardBody>
        </Card>
        <Card>
          <CardBody className="grid gap-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <CalendarOff className="size-4" /> Unscheduled
              <span className="text-muted-foreground font-normal">{unscheduled.length}</span>
            </h2>
            {unscheduled.length === 0 ? (
              <p className="text-muted-foreground text-sm">Every open ticket is on the timeline.</p>
            ) : (
              <ul className="grid max-h-96 gap-1 overflow-y-auto">
                {unscheduled.map((t) => (
                  <li key={t.id} className="hover:bg-muted/40 flex items-center gap-2 rounded-lg px-2 py-1">
                    <StatusIcon status={t.status} />
                    <TicketKey value={`${project.key}-${t.number}`} />
                    <Link
                      href={`/projects/${project.key}/tickets/${t.number}`}
                      className="hover:text-primary min-w-0 flex-1 truncate text-sm"
                    >
                      {t.title}
                    </Link>
                    <ScheduleButton ticketId={t.id} estimate={t.estimate} today={today} />
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
