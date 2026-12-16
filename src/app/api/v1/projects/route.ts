import { NextResponse } from "next/server";
import { authenticateApi } from "@/lib/api-auth";
import { listProjects } from "@/lib/queries";

export async function GET(request: Request) {
  const auth = await authenticateApi(request);
  if (auth instanceof NextResponse) return auth;
  const rows = await listProjects(auth.organizationId);
  return NextResponse.json({
    data: rows.map(({ project, open, done }) => ({
      key: project.key,
      name: project.name,
      description: project.description,
      openTickets: open,
      doneTickets: done,
      createdAt: project.createdAt,
    })),
  });
}
