import { ListChecks, Plus, Radar } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar, LabelChip, PriorityIcon, StatusIcon, TicketKey, TypeIcon } from "@/components/tickets";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, Table, Td, Th } from "@/components/ui/primitives";
import type { TicketPriority, TicketStatus, TicketType } from "@/lib/db/schema";
import { requireProject } from "@/lib/project-context";
import { listLabels, listOrgPeople, listSprints, listTickets } from "@/lib/queries";
import { STATUS_META, TICKET_PRIORITIES, TICKET_STATUSES, TICKET_TYPES } from "@/lib/tickets";
import { cn, timeAgo, todayIso } from "@/lib/utils";
import { TicketFilters } from "./filters";

export const metadata: Metadata = { title: "Tickets" };

function pick<T extends string>(value: string | string[] | undefined, allowed: readonly T[]): T[] | undefined {
  const v = typeof value === "string" ? value : undefined;
  return v && (allowed as readonly string[]).includes(v) ? [v as T] : undefined;
}

export default async function ListPage({ params, searchParams }: PageProps<"/projects/[key]/list">) {
  const { key } = await params;
  const sp = await searchParams;
  const { project, org, user } = await requireProject(key);
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);

  const [tickets, people, labels, sprints] = await Promise.all([
    listTickets(
      project.id,
      {
        q: str("q"),
        status: pick<TicketStatus>(sp.status, TICKET_STATUSES),
        priority: pick<TicketPriority>(sp.priority, TICKET_PRIORITIES),
        type: pick<TicketType>(sp.type, TICKET_TYPES),
        assignee: str("assignee"),
        label: str("label"),
        sprint: str("sprint"),
      },
      user.id,
    ),
    listOrgPeople(org.id),
    listLabels(project.id),
    listSprints(project.id),
  ]);
  const today = todayIso();

  return (
    <>
      <TicketFilters people={people} labels={labels} sprints={sprints.filter((s) => s.status !== "completed")} />
      {tickets.length === 0 ? (
        <EmptyState
          icon={<ListChecks />}
          title="No ticket matches"
          description="Try other filters, or create the first ticket of this project."
          action={
            <Button asChild>
              <Link href={`/projects/${project.key}/new`}>
                <Plus /> New ticket
              </Link>
            </Button>
          }
        />
      ) : (
        <Card>
          <Table>
            <thead>
              <tr>
                <Th className="w-10" />
                <Th className="w-24">Key</Th>
                <Th>Title</Th>
                <Th className="hidden md:table-cell">Status</Th>
                <Th className="hidden lg:table-cell">Due</Th>
                <Th className="hidden sm:table-cell">Updated</Th>
                <Th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {tickets.map((t) => {
                const href = `/projects/${project.key}/tickets/${t.number}`;
                const overdue = t.dueDate && t.dueDate < today && t.status !== "done" && t.status !== "cancelled";
                return (
                  <tr key={t.id} className="group hover:bg-muted/40 transition-colors">
                    <Td className="pr-0">
                      <PriorityIcon priority={t.priority} />
                    </Td>
                    <Td>
                      <Link href={href}>
                        <TicketKey value={`${project.key}-${t.number}`} />
                      </Link>
                    </Td>
                    <Td className="w-full max-w-0">
                      <Link href={href} className="flex min-w-0 items-center gap-2">
                        <TypeIcon type={t.type} className="size-3.5" />
                        <span
                          className={cn(
                            "group-hover:text-primary truncate font-medium",
                            t.status === "done" && "text-muted-foreground",
                          )}
                        >
                          {t.title}
                        </span>
                        {t.externalSource === "vigie" && (
                          <Radar className="size-3.5 shrink-0 text-orange-500" aria-label="From Vigie" />
                        )}
                        <span className="hidden shrink-0 gap-1 xl:flex">
                          {t.labels.slice(0, 2).map((l) => (
                            <LabelChip key={l.id} name={l.name} color={l.color} />
                          ))}
                        </span>
                      </Link>
                    </Td>
                    <Td className="hidden whitespace-nowrap md:table-cell">
                      <span className="inline-flex items-center gap-1.5">
                        <StatusIcon status={t.status} /> {STATUS_META[t.status].label}
                      </span>
                    </Td>
                    <Td
                      className={cn(
                        "text-muted-foreground hidden whitespace-nowrap lg:table-cell",
                        overdue && "text-danger font-medium",
                      )}
                    >
                      {t.dueDate ?? "—"}
                    </Td>
                    <Td className="text-muted-foreground hidden whitespace-nowrap sm:table-cell">{timeAgo(t.updatedAt)}</Td>
                    <Td>
                      <Avatar name={t.assigneeName} size="sm" />
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </Card>
      )}
      <p className="text-muted-foreground mt-3 text-xs">{tickets.length} ticket(s)</p>
    </>
  );
}
