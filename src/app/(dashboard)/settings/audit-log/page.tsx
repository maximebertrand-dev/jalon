import type { Metadata } from "next";
import { Badge, Card, CardBody, CardHeader, Table, Td, Th } from "@/components/ui/primitives";
import { requireRole } from "@/lib/auth/dal";
import { listAuditLogs } from "@/lib/queries";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Audit log" };

export default async function AuditLogPage() {
  const ctx = await requireRole("admin");
  const logs = await listAuditLogs(ctx.org.id);
  return (
    <Card>
      <CardHeader title="Audit log" description="Who did what, and when. Last 200 events." />
      {logs.length === 0 ? (
        <CardBody className="text-muted-foreground text-sm">Nothing recorded yet.</CardBody>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Event</Th>
              <Th>Actor</Th>
              <Th className="text-right">Date</Th>
            </tr>
          </thead>
          <tbody>
            {logs.map(({ log, actorName, actorEmail }) => (
              <tr key={log.id}>
                <Td>
                  <Badge className="font-mono">{log.action}</Badge>
                  {log.target && <span className="text-muted-foreground ml-2">{log.target}</span>}
                </Td>
                <Td>
                  <span title={actorEmail ?? undefined}>{actorName ?? "System"}</span>
                </Td>
                <Td className="text-muted-foreground text-right whitespace-nowrap">{formatDateTime(log.createdAt)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}
