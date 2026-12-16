import type { Metadata } from "next";
import { createProjectAction } from "@/actions/projects";
import { PageHeader } from "@/components/ui/primitives";
import { requireRole } from "@/lib/auth/dal";
import { listOrgPeople } from "@/lib/queries";
import { ProjectForm } from "../project-form";

export const metadata: Metadata = { title: "New project" };

export default async function NewProjectPage() {
  const ctx = await requireRole("admin");
  const people = await listOrgPeople(ctx.org.id);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="New project" description="Default labels are created for you; add sprints when you're ready." />
      <ProjectForm action={createProjectAction} people={people} submitLabel="Create project" />
    </div>
  );
}
