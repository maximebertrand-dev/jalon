import { ChartColumn, TrendingDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardBody, CardHeader, EmptyState } from "@/components/ui/primitives";
import { getAgileReport } from "@/lib/planning-queries";
import { average, burndown, leadTimes, median, spanDays, todayIso } from "@/lib/planning";
import { requireProject } from "@/lib/project-context";
import { sprintProgress } from "@/lib/tickets";
import { BurndownChart, VelocityChart } from "./charts";

export const metadata: Metadata = { title: "Agile" };

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <Card className="p-4">
      <div className="text-muted-foreground text-xs font-medium">{label}</div>
      <div className="mt-1 text-2xl font-semibold tracking-tight">{value}</div>
      <div className="text-muted-foreground mt-0.5 text-xs">{hint}</div>
    </Card>
  );
}

export default async function AgilePage({ params }: PageProps<"/projects/[key]/agile">) {
  const { key } = await params;
  const { project } = await requireProject(key);
  const report = await getAgileReport(project.id);
  const today = todayIso();

  const chart = report.active ? burndown(report.active, report.activeTickets, today) : null;
  const progress = sprintProgress(report.activeTickets);
  const avgVelocity = average(report.velocity.map((v) => v.points));
  const lead = median(leadTimes(report.finished));
  const daysLeft = report.active?.endDate ? Math.max(0, spanDays(today, report.active.endDate) - 1) : null;

  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Velocity"
          value={avgVelocity === null ? "—" : `${Math.round(avgVelocity * 10) / 10} pts`}
          hint={
            report.velocity.length ? `average of the last ${report.velocity.length} sprints` : "complete a sprint to measure it"
          }
        />
        <Stat
          label="Lead time"
          value={lead === null ? "—" : `${Math.round(lead * 10) / 10} d`}
          hint="median, creation → done, last 30 days"
        />
        <Stat label="Throughput" value={String(report.finished.length)} hint="tickets done in the last 30 days" />
        <Stat
          label="Work in progress"
          value={String(report.wip?.inProgress ?? 0)}
          hint={`in progress or review · ${report.wip?.open ?? 0} open`}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader
            title={report.active ? `Burndown · ${report.active.name}` : "Burndown"}
            description={
              report.active
                ? `${progress.done}/${progress.total} tickets done${daysLeft !== null ? ` · ${daysLeft} day${daysLeft === 1 ? "" : "s"} left` : ""}${report.active.goal ? ` · ${report.active.goal}` : ""}`
                : "Remaining work of the active sprint, day by day."
            }
          />
          <CardBody>
            {chart ? (
              <BurndownChart data={chart} today={today} />
            ) : (
              <EmptyState
                icon={<TrendingDown />}
                title={report.active ? "The sprint has no start date" : "No active sprint"}
                description="Start a sprint to follow its burndown here."
                action={
                  <Link href={`/projects/${project.key}/sprints`} className="text-primary text-sm font-medium hover:underline">
                    Go to sprints
                  </Link>
                }
              />
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Velocity" description="Story points completed in each finished sprint, against the average." />
          <CardBody>
            {report.velocity.length ? (
              <VelocityChart sprints={report.velocity} average={avgVelocity} />
            ) : (
              <EmptyState
                icon={<ChartColumn />}
                title="No finished sprint yet"
                description="Velocity appears once a sprint is completed. Estimate tickets in points to make it meaningful."
              />
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
