# Vigie integration

Jalon and [Vigie](https://github.com/maximebertrand-dev/vigie) are separate products. They integrate through two
public contracts only — no shared database, no shared code, no version lock-step.

```mermaid
flowchart LR
  V[Vigie] -- "1 · webhook (JSON)" --> J[Jalon]
  J -- "2 · GET /api/public/status/:slug" --> V
```

## 1. Vigie → Jalon: incidents become tickets

Jalon exposes one inbound endpoint per project:

```
POST {JALON_PUBLIC_URL}/api/integrations/vigie/{token}
```

The token (`jlv_…`, 192 bits) is generated in **Project → Settings → Vigie integration**, shown once, stored hashed,
and can be rotated at any time. In Vigie, create a **Webhook** notification channel with this URL.

### Payload (Vigie generic webhook)

```json
{
  "event": "monitor.down",
  "title": "Public API is down",
  "message": "https://api.example.com failed 2 consecutive check(s).\nReason: Unexpected status 502",
  "severity": "critical",
  "url": "https://vigie.example.com/monitors/<monitorId>",
  "data": { "monitorId": "…", "incidentId": "…", "error": "Unexpected status 502" },
  "timestamp": "2026-12-16T10:00:00.000Z"
}
```

Unknown fields are ignored, so Vigie can add data without breaking Jalon.

### Behaviour

| Vigie event                              | Jalon action                                                                                                                                                                                   |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `test`                                   | Recorded (shows "last event" in settings), nothing created                                                                                                                                     |
| `monitor.down`, `incident.created`       | Creates an **incident** ticket (`To do`), priority from severity/impact, link back to Vigie. If an open ticket already exists for the same Vigie incident (or monitor), adds a comment instead |
| `incident.updated`                       | Adds a comment with the new status                                                                                                                                                             |
| `monitor.recovered`, `incident.resolved` | Adds a comment and, if _auto-close_ is on (default), moves the ticket to **Done**                                                                                                              |

Priority mapping: impact `critical` → Urgent, `major` → High, `minor` → Medium, `none` → Low; otherwise severity
`critical` → Urgent, `warning` → High, else Medium.

Deduplication keys, in order: `incident:<incidentId>`, then `monitor:<monitorId>`.

Responses: `200 {"ok":true,"action":"created|commented|closed|ignored|test","ticket":"WEB-12"}`, `404` for unknown
tokens, `422` for invalid payloads. Requests are rate limited (120/min per token).

## 2. Jalon → Vigie: live service health

Optionally set the **Vigie URL** and a **status page slug** in the integration settings. Jalon reads
`GET {vigie}/api/public/status/{slug}` (public, no credentials) and shows the overall status in the project header and
per-component uptime in the settings page. In the SaaS edition, URLs resolving to private networks are rejected.

## Self-hosted tips

- Both apps can run on the same Docker network: point Vigie's webhook to `http://jalon-web:3000/...` (Vigie ≥ 0.2
  accepts `http://` webhooks in its self-hosted edition) and Jalon's health panel to `http://vigie-web:3000`.
- Each app keeps its own PostgreSQL database; back them up independently.
