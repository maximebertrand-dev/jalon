import { ArrowLeft, ExternalLink, MessageSquare, Radar, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteCommentAction, deleteTicketAction } from "@/actions/tickets";
import { ConfirmButton } from "@/components/confirm-button";
import { Markdown } from "@/components/markdown";
import { Avatar, TicketKey, TypeIcon } from "@/components/tickets";
import { Card, CardBody } from "@/components/ui/primitives";
import { hasRole } from "@/lib/auth/dal";
import { requireProject } from "@/lib/project-context";
import { listMilestones } from "@/lib/planning-queries";
import { getTicket, listLabels, listOrgPeople, listSprints } from "@/lib/queries";
import { PRIORITY_META, STATUS_META, TYPE_META } from "@/lib/tickets";
import { formatDateTime, timeAgo } from "@/lib/utils";
import { CommentForm, EditableDescription, EditableTitle, TicketSidebar } from "../../ticket-ui";

type Params = PageProps<"/projects/[key]/tickets/[number]">;

async function load(params: Params["params"]) {
  const { key, number } = await params;
  const ctx = await requireProject(key);
  const n = Number(number);
  if (!Number.isInteger(n) || n < 1) notFound();
  const data = await getTicket(ctx.org.id, ctx.project.key, n);
  if (!data) notFound();
  return { ctx, data };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { data } = await load(params);
  return { title: `${data.project.key}-${data.ticket.number} ${data.ticket.title}` };
}

function describeActivity(field: string, from: string | null, to: string | null) {
  const label = (v: string | null, map?: Record<string, { label: string }>) => (v ? (map?.[v]?.label ?? v) : "none");
  switch (field) {
    case "created":
      return "created the ticket";
    case "status":
      return `changed status from ${label(from, STATUS_META)} to ${label(to, STATUS_META)}`;
    case "priority":
      return `set priority to ${label(to, PRIORITY_META)}`;
    case "type":
      return `changed type to ${label(to, TYPE_META)}`;
    case "assigneeId":
      return to ? `assigned ${to}` : "removed the assignee";
    case "sprintId":
      return to ? `moved to ${to}` : "removed from sprint";
    case "labels":
      return to ? `set labels: ${to}` : "removed all labels";
    case "description":
      return "updated the description";
    case "title":
      return `renamed to “${to}”`;
    case "estimate":
      return to ? `estimated ${to} points` : "removed the estimate";
    case "startDate":
      return to ? `set start date to ${to}` : "removed the start date";
    case "dueDate":
      return to ? `set due date to ${to}` : "removed the due date";
    case "milestoneId":
      return to ? `linked to milestone ${to}` : "removed the milestone";
    default:
      return `updated ${field}`;
  }
}

export default async function TicketPage({ params }: Params) {
  const { ctx, data } = await load(params);
  const { ticket, project } = data;
  const [people, sprints, labels, milestones] = await Promise.all([
    listOrgPeople(ctx.org.id),
    listSprints(project.id),
    listLabels(project.id),
    listMilestones(project.id),
  ]);

  // One chronological stream of comments and changes.
  const timeline = [
    ...data.comments.map((c) => ({ kind: "comment" as const, at: c.comment.createdAt, ...c })),
    ...data.activity.map((a) => ({ kind: "activity" as const, at: a.activity.createdAt, ...a })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());

  return (
    <div className="mx-auto max-w-6xl">
      <Link
        href={`/projects/${project.key}`}
        className="text-muted-foreground hover:text-foreground mb-4 inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" /> {project.name}
      </Link>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid min-w-0 content-start gap-6">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <TypeIcon type={ticket.type} />
              <TicketKey value={`${project.key}-${ticket.number}`} className="text-sm" />
              {ticket.externalSource === "vigie" && (
                <a
                  href={ticket.externalUrl ?? undefined}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-md bg-orange-500/10 px-2 py-0.5 text-xs font-medium text-orange-600 hover:underline dark:text-orange-400"
                >
                  <Radar className="size-3.5" /> Opened by Vigie {ticket.externalUrl && <ExternalLink className="size-3" />}
                </a>
              )}
            </div>
            <EditableTitle ticketId={ticket.id} title={ticket.title} />
          </div>

          <Card>
            <CardBody>
              <EditableDescription ticketId={ticket.id} description={ticket.description} />
            </CardBody>
          </Card>

          <section>
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <MessageSquare className="size-4" /> Activity
            </h2>
            <ol className="grid gap-4">
              {timeline.map((item) =>
                item.kind === "comment" ? (
                  <li key={`c-${item.comment.id}`} className="flex gap-3">
                    <Avatar name={item.authorName ?? item.comment.authorLabel ?? "?"} />
                    <div className="bg-card min-w-0 flex-1 rounded-xl border p-4 shadow-xs">
                      <div className="text-muted-foreground mb-2 flex items-center gap-2 text-xs">
                        <span className="text-foreground font-medium">{item.authorName ?? item.comment.authorLabel}</span>
                        <span title={formatDateTime(item.at)}>{timeAgo(item.at)}</span>
                        {(item.comment.authorId === ctx.user.id || hasRole(ctx.role, "admin")) && (
                          <span className="ml-auto">
                            <ConfirmButton
                              action={deleteCommentAction.bind(null, item.comment.id)}
                              title="Delete this comment?"
                              description="This cannot be undone."
                              size="icon-sm"
                              variant="ghost"
                            >
                              <Trash2 />
                            </ConfirmButton>
                          </span>
                        )}
                      </div>
                      <Markdown>{item.comment.body}</Markdown>
                    </div>
                  </li>
                ) : (
                  <li key={`a-${item.activity.id}`} className="text-muted-foreground flex items-center gap-3 pl-1.5 text-xs">
                    <span className="bg-muted-foreground/50 size-1.5 rounded-full" />
                    <span>
                      <span className="text-foreground font-medium">
                        {item.actorName ?? item.activity.actorLabel ?? "Someone"}
                      </span>{" "}
                      {describeActivity(item.activity.field, item.activity.fromValue, item.activity.toValue)}
                    </span>
                    <span title={formatDateTime(item.at)}>· {timeAgo(item.at)}</span>
                  </li>
                ),
              )}
            </ol>
            <div className="mt-6">
              <CommentForm ticketId={ticket.id} />
            </div>
          </section>
        </div>

        <aside className="grid content-start gap-4">
          <Card>
            <CardBody className="py-3">
              <TicketSidebar
                ticket={ticket}
                people={people}
                sprints={sprints.filter((s) => s.status !== "completed" || s.id === ticket.sprintId)}
                milestones={milestones.map(({ milestone }) => milestone)}
                labels={labels}
                selectedLabels={data.labelIds}
              />
            </CardBody>
          </Card>
          <div className="text-muted-foreground grid gap-1 px-1 text-xs">
            <span>
              Reported by {data.reporterName ?? "an integration"} · {timeAgo(ticket.createdAt)}
            </span>
            <span>Updated {timeAgo(ticket.updatedAt)}</span>
            {ticket.completedAt && <span>Completed {formatDateTime(ticket.completedAt)}</span>}
          </div>
          {hasRole(ctx.role, "admin") && (
            <ConfirmButton
              action={deleteTicketAction.bind(null, ticket.id)}
              title={`Delete ${project.key}-${ticket.number}?`}
              description="The ticket, its comments and history will be permanently deleted."
              size="sm"
            >
              <Trash2 /> Delete ticket
            </ConfirmButton>
          )}
        </aside>
      </div>
    </div>
  );
}
