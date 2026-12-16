import { AlarmClock, CheckCircle2, CircleDot, Inbox, Siren, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { StatCard } from "@/components/stat-card";
import { Avatar, PriorityIcon, StatusIcon, TicketKey, TypeIcon } from "@/components/tickets";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/primitives";
import { requireOrg } from "@/lib/auth/dal";
import { getMyWork, listProjects } from "@/lib/queries";
import { STATUS_META } from "@/lib/tickets";
import { cn, timeAgo, todayIso } from "@/lib/utils";

export const metadata: Metadata = { title: "My work" };

const ACTIVITY_VERB: Record<string, string> = {
  created: "created",
  status: "moved",
  assigneeId: "reassigned",
  priority: "reprioritised",
  labels: "relabelled",
  sprintId: "rescheduled",
};

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const ctx = await requireOrg();
  const [{ mine, recent, counts }, projects] = await Promise.all([getMyWork(ctx.org.id, ctx.user.id), listProjects(ctx.org.id)]);
  const { welcome } = await searchParams;
  const today = todayIso();

  return (
    <>
      <PageHeader title={`Hi ${ctx.user.name.split(" ")[0]} 👋`} description={`Your work across ${ctx.org.name}.`} />

      {(welcome || projects.length === 0) && (
        <Card className="border-primary/30 from-accent/80 to-card mb-6 bg-gradient-to-r p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <span className="bg-primary text-primary-foreground flex size-10 items-center justify-center rounded-xl">
              <Sparkles className="size-5" />
            </span>
            <div className="flex-1">
              <h2 className="font-semibold">Welcome to Jalon</h2>
              <p className="text-muted-foreground text-sm">
                Create a project, invite your team, and connect Vigie to turn outages into tickets.
              </p>
            </div>
            <Button asChild variant="outline">
              <Link href="/projects/new">Create a project</Link>
            </Button>
          </div>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Open tickets" value={counts.open} hint={`${counts.inProgress} in progress`} icon={<CircleDot />} />
        <StatCard label="Done this week" value={counts.doneWeek} icon={<CheckCircle2 />} tone="success" />
        <StatCard label="Overdue" value={counts.overdue} icon={<AlarmClock />} tone={counts.overdue ? "danger" : "default"} />
        <StatCard
          label="Open incidents"
          value={counts.incidents}
          hint="From Vigie or declared"
          icon={<Siren />}
          tone={counts.incidents ? "warning" : "default"}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader title="Assigned to me" description="Open tickets, most urgent first" />
          {mine.length === 0 ? (
            <div className="p-5">
              <EmptyState icon={<Inbox />} title="Inbox zero" description="Nothing is assigned to you right now." />
            </div>
          ) : (
            <ul className="divide-y">
              {mine.map((t) => {
                const overdue = t.dueDate && t.dueDate < today;
                return (
                  <li key={t.id}>
                    <Link
                      href={`/projects/${t.projectKey}/tickets/${t.number}`}
                      className="hover:bg-muted/40 flex items-center gap-3 px-5 py-3 transition-colors"
                    >
                      <PriorityIcon priority={t.priority} />
                      <StatusIcon status={t.status} />
                      <TicketKey value={`${t.projectKey}-${t.number}`} className="w-16 shrink-0" />
                      <TypeIcon type={t.type} className="size-3.5" />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{t.title}</span>
                      {t.dueDate && (
                        <span
                          className={cn("text-muted-foreground hidden text-xs sm:inline", overdue && "text-danger font-medium")}
                        >
                          {t.dueDate}
                        </span>
                      )}
                      <span className="text-muted-foreground hidden text-xs md:inline">{STATUS_META[t.status].label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Recent activity" />
          {recent.length === 0 ? (
            <p className="text-muted-foreground p-5 text-sm">No activity yet.</p>
          ) : (
            <ul className="divide-y">
              {recent.map(({ activity, actorName, ticketNumber, ticketTitle, projectKey }) => (
                <li key={activity.id}>
                  <Link
                    href={`/projects/${projectKey}/tickets/${ticketNumber}`}
                    className="hover:bg-muted/40 flex gap-3 px-5 py-3 transition-colors"
                  >
                    <Avatar name={actorName ?? activity.actorLabel ?? "?"} size="sm" className="mt-0.5" />
                    <div className="min-w-0 text-sm">
                      <p className="truncate">
                        <span className="font-medium">{actorName ?? activity.actorLabel ?? "Someone"}</span>{" "}
                        <span className="text-muted-foreground">{ACTIVITY_VERB[activity.field] ?? "updated"}</span>{" "}
                        <span className="font-mono text-xs">
                          {projectKey}-{ticketNumber}
                        </span>
                      </p>
                      <p className="text-muted-foreground truncate text-xs">
                        {ticketTitle} · {timeAgo(activity.createdAt)}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
