import { Archive, Radar, Trash2, Unplug } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { archiveProjectAction, deleteProjectAction, disconnectVigieAction, updateProjectAction } from "@/actions/projects";
import { ActionButton, ConfirmButton } from "@/components/confirm-button";
import { Badge, Card, CardBody, CardHeader, Skeleton } from "@/components/ui/primitives";
import { hasRole } from "@/lib/auth/dal";
import { requireProject } from "@/lib/project-context";
import { getIntegration, listLabels, listOrgPeople } from "@/lib/queries";
import { timeAgo } from "@/lib/utils";
import { ProjectForm } from "../../project-form";
import { VigieHealthPanel } from "../vigie-health";
import { LabelsEditor, VigieConnect, VigieSettingsForm } from "./settings-ui";

export const metadata: Metadata = { title: "Project settings" };

export default async function ProjectSettingsPage({ params }: PageProps<"/projects/[key]/settings">) {
  const { key } = await params;
  const { project, org, role } = await requireProject(key);
  const [people, labels, integration] = await Promise.all([
    listOrgPeople(org.id),
    listLabels(project.id),
    getIntegration(project.id),
  ]);
  const isAdmin = hasRole(role, "admin");

  return (
    <div className="mx-auto grid max-w-4xl gap-6">
      {isAdmin && (
        <ProjectForm
          action={updateProjectAction.bind(null, project.id)}
          people={people}
          project={project}
          submitLabel="Save project"
        />
      )}

      <Card>
        <CardHeader title="Labels" description="Categorise tickets across the board and the list." />
        <CardBody>
          <LabelsEditor projectId={project.id} labels={labels} canDelete={isAdmin} />
        </CardBody>
      </Card>

      <Card id="vigie">
        <CardHeader
          title={
            <span className="inline-flex items-center gap-2">
              <Radar className="size-4 text-orange-500" /> Vigie integration
              {integration ? <Badge tone="success">Connected</Badge> : <Badge>Not connected</Badge>}
            </span>
          }
          description="Turn Vigie outages and incidents into tickets automatically, and see live service health."
        />
        <CardBody className="grid gap-6">
          {!isAdmin ? (
            <p className="text-muted-foreground text-sm">Only admins can configure integrations.</p>
          ) : (
            <>
              <VigieConnect projectId={project.id} connected={Boolean(integration)} />
              {integration && (
                <>
                  <p className="text-muted-foreground text-xs">
                    Webhook token <code className="font-mono">{integration.tokenPrefix}…</code> ·{" "}
                    {integration.lastEventAt
                      ? `${integration.eventsReceived} event(s), last “${integration.lastEventKind}” ${timeAgo(integration.lastEventAt)}`
                      : "no event received yet"}
                  </p>
                  <VigieSettingsForm projectId={project.id} settings={integration.settings} people={people} />
                  <div>
                    <ConfirmButton
                      action={disconnectVigieAction.bind(null, project.id)}
                      title="Disconnect Vigie?"
                      description="The webhook URL stops working immediately. Existing tickets are kept."
                      confirmLabel="Disconnect"
                      size="sm"
                    >
                      <Unplug /> Disconnect
                    </ConfirmButton>
                  </div>
                </>
              )}
            </>
          )}
        </CardBody>
      </Card>

      {integration?.settings.baseUrl && integration.settings.statusPageSlug && (
        <Suspense fallback={<Skeleton className="h-40 rounded-xl" />}>
          <VigieHealthPanel baseUrl={integration.settings.baseUrl} slug={integration.settings.statusPageSlug} />
        </Suspense>
      )}

      {isAdmin && (
        <Card className="border-danger/30">
          <CardHeader title="Danger zone" />
          <CardBody className="flex flex-wrap gap-3">
            <ActionButton
              action={archiveProjectAction.bind(null, project.id)}
              successMessage={project.archivedAt ? "Project restored" : "Project archived"}
            >
              <Archive /> {project.archivedAt ? "Unarchive project" : "Archive project"}
            </ActionButton>
            {role === "owner" && (
              <ConfirmButton
                action={deleteProjectAction.bind(null, project.id)}
                title={`Delete ${project.name}?`}
                description="Every ticket, comment, sprint and label of this project will be permanently deleted."
                confirmLabel="Delete forever"
                variant="destructive"
              >
                <Trash2 /> Delete project
              </ConfirmButton>
            )}
          </CardBody>
        </Card>
      )}
    </div>
  );
}
