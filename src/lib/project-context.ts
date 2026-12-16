import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { requireOrg } from "@/lib/auth/dal";
import { getProjectByKey } from "@/lib/queries";

/** Resolves `/projects/[key]` within the active workspace, or 404s. */
export const requireProject = cache(async (key: string) => {
  const ctx = await requireOrg();
  if (!/^[A-Za-z][A-Za-z0-9]{1,5}$/.test(key)) notFound();
  const project = await getProjectByKey(ctx.org.id, key);
  if (!project) notFound();
  return { ...ctx, project };
});
