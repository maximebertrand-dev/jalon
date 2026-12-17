import type { Metadata } from "next";
import { listMilestones } from "@/lib/planning-queries";
import { requireProject } from "@/lib/project-context";
import { listLabels, listOrgPeople, listSprints } from "@/lib/queries";
import { NewTicketForm } from "../ticket-form";

export const metadata: Metadata = { title: "New ticket" };

export default async function NewTicketPage({ params }: PageProps<"/projects/[key]/new">) {
  const { key } = await params;
  const { project, org } = await requireProject(key);
  const [people, sprints, labels, milestones] = await Promise.all([
    listOrgPeople(org.id),
    listSprints(project.id),
    listLabels(project.id),
    listMilestones(project.id),
  ]);
  const open = sprints.filter((s) => s.status !== "completed");
  return (
    <NewTicketForm
      projectId={project.id}
      people={people}
      sprints={open}
      milestones={milestones.map(({ milestone }) => milestone)}
      labels={labels}
      defaultSprintId={open.find((s) => s.status === "active")?.id}
    />
  );
}
