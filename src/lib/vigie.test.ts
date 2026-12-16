import { describe, expect, it } from "vitest";
import { externalKeys, priorityFor, vigieEventSchema } from "./vigie";

// Payloads exactly as emitted by Vigie's generic webhook channel.
const down = {
  event: "monitor.down",
  title: "Public API is down",
  message: "https://api.example.com failed 2 consecutive check(s).\nReason: Unexpected status 502",
  severity: "critical",
  url: "https://vigie.example.com/monitors/5b0d1c56-6c3e-4b7a-9a1d-1f1f1f1f1f1f",
  data: {
    monitorId: "5b0d1c56-6c3e-4b7a-9a1d-1f1f1f1f1f1f",
    incidentId: "9a8b7c6d-0000-4000-8000-000000000001",
    error: "Unexpected status 502",
    latencyMs: null,
  },
  timestamp: "2026-12-16T10:00:00.000Z",
};

describe("vigieEventSchema", () => {
  it("accepts Vigie monitor and incident payloads", () => {
    expect(vigieEventSchema.safeParse(down).success).toBe(true);
    expect(
      vigieEventSchema.safeParse({
        event: "incident.created",
        title: "New incident: Elevated latency",
        message: "We are investigating.",
        severity: "warning",
        data: { incidentId: "x", impact: "minor", status: "investigating" },
      }).success,
    ).toBe(true);
  });

  it("rejects unknown events", () => {
    expect(vigieEventSchema.safeParse({ ...down, event: "monitor.exploded" }).success).toBe(false);
  });

  it("tolerates extra fields for forward compatibility", () => {
    const parsed = vigieEventSchema.parse({ ...down, data: { ...down.data, region: "eu-west" }, extra: true });
    expect(parsed.data.monitorId).toBe(down.data.monitorId);
  });
});

describe("mapping", () => {
  it("maps severity and impact to ticket priority", () => {
    expect(priorityFor(vigieEventSchema.parse(down))).toBe("urgent");
    expect(priorityFor(vigieEventSchema.parse({ ...down, severity: "warning", data: {} }))).toBe("high");
    expect(priorityFor(vigieEventSchema.parse({ ...down, data: { impact: "minor" } }))).toBe("medium");
    expect(priorityFor(vigieEventSchema.parse({ ...down, data: { impact: "none" } }))).toBe("low");
  });

  it("deduplicates on the Vigie incident first, then the monitor", () => {
    expect(externalKeys(vigieEventSchema.parse(down))).toEqual([
      `incident:${down.data.incidentId}`,
      `monitor:${down.data.monitorId}`,
    ]);
    expect(externalKeys(vigieEventSchema.parse({ ...down, data: { monitorId: "m1" } }))).toEqual(["monitor:m1"]);
  });
});
