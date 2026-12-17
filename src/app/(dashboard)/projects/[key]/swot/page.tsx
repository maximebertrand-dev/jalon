import type { Metadata } from "next";
import { listSwotItems } from "@/lib/planning-queries";
import { requireProject } from "@/lib/project-context";
import { SwotBoard } from "./swot-board";

export const metadata: Metadata = { title: "SWOT" };

export default async function SwotPage({ params }: PageProps<"/projects/[key]/swot">) {
  const { key } = await params;
  const { project } = await requireProject(key);
  const items = await listSwotItems(project.id);

  return (
    <div className="mx-auto grid max-w-6xl gap-4">
      <p className="text-muted-foreground text-sm">
        Strengths, weaknesses, opportunities and threats of the project, shared by the team. Double-click an item to edit it; turn
        a weakness or a threat into a ticket from its menu.
      </p>
      <SwotBoard
        projectId={project.id}
        projectKey={project.key}
        items={items.map((i) => ({
          id: i.id,
          quadrant: i.quadrant,
          body: i.body,
          ticketNumber: i.ticketNumber,
          ticketStatus: i.ticketStatus,
        }))}
      />
    </div>
  );
}
