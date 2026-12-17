<div align="center">

<img src="src/app/icon.svg" width="64" height="64" alt="Jalon logo" />

# Jalon

**Lightweight project management and ticketing — integrated with [Vigie](https://github.com/maximebertrand-dev/vigie).**

[![CI](https://github.com/maximebertrand-dev/jalon/actions/workflows/ci.yml/badge.svg)](https://github.com/maximebertrand-dev/jalon/actions/workflows/ci.yml)
[![Release](https://github.com/maximebertrand-dev/jalon/actions/workflows/release.yml/badge.svg)](https://github.com/maximebertrand-dev/jalon/actions/workflows/release.yml)
![License](https://img.shields.io/badge/license-AGPL--3.0-6366f1)

</div>

---

Jalon gives teams exactly what they need to ship: **projects, tickets, a Kanban board, a filterable list and sprints** —
without the bloat. It is part of the Vigie ecosystem: production outages detected by Vigie become incident tickets
automatically, get updated as the incident evolves, and close themselves when the service recovers.

Jalon and Vigie are **independent products** with their own repositories, releases and databases. They integrate only
through public, versioned contracts (see [docs/integrations/vigie.md](docs/integrations/vigie.md)).

## Features

|                          |                                                                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| 🗂️ **Projects**          | Short keys (`WEB` → `WEB-42`), colour, lead, default labels, archive                                                |
| 🎫 **Tickets**           | Task · bug · story · incident, 6-step workflow, priority, assignee, labels, points, due date, Markdown              |
| 🧱 **Board**             | Drag & drop across columns with stable ordering, quick-add, filters, sprint scope                                   |
| 📋 **List**              | URL-driven filters (status, priority, type, assignee, label, sprint, search) — shareable links                      |
| ⏱️ **Sprints**           | Plan, start, complete; points-based progress; unfinished work carried over automatically                            |
| 📅 **Gantt**             | Timeline of dated work and sprints, milestones, drag or arrow keys to reschedule                                    |
| 📈 **Agile**             | Sprint burndown, velocity, lead time, throughput and work in progress                                               |
| 🧭 **SWOT**              | Strengths, weaknesses, opportunities and threats per project; turn an item into a ticket                            |
| 🔐 **Single sign-on**    | OpenID Connect per workspace (Keycloak, Google, Entra ID), required SSO, emergency admin access                     |
| 💬 **Collaboration**     | Markdown comments and a full change history on one timeline, "My work" inbox                                        |
| 📡 **Vigie integration** | Inbound webhook → incident tickets (deduplicated), comments on updates, auto-close on recovery, live service health |
| 🔑 **API**               | REST API with API keys, Prometheus metrics, health/readiness probes                                                 |
| 🏢 **Workspaces**        | Multi-tenant, roles (owner/admin/member), invitations, audit log, platform admin console                            |
| ⌨️ **Smooth UX**         | ⌘K palette (type `WEB-42` to jump), light/dark themes, optimistic updates                                           |

## Quick start

### Desktop app (recommended on a laptop or workstation)

Download the installer from [Releases](https://github.com/maximebertrand-dev/jalon/releases) and run it:

| OS                        | File                                                    |
| ------------------------- | ------------------------------------------------------- |
| **Windows**               | `Jalon-Setup-<version>-win-x64.exe`                     |
| **macOS** (Apple Silicon) | `Jalon-Setup-<version>-mac-arm64.dmg`                   |
| **macOS** (Intel)         | `Jalon-Setup-<version>-mac-x64.dmg`                     |
| **Linux**                 | `Jalon-Setup-<version>-linux-x86_64.AppImage` or `.deb` |

The **Jalon** app checks (or installs) Docker/Podman, asks a few questions, starts Jalon and opens it in your browser.
Reopen it from the Start menu any time to stop, update, read logs or uninstall. See [desktop/](desktop) for details,
including code signing.

### Command line (servers, automation)

| OS                | Command                                                                                               |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| **Linux / macOS** | `curl -fsSL https://raw.githubusercontent.com/maximebertrand-dev/jalon/main/scripts/install.sh \| sh` |
| **Windows**       | `irm https://raw.githubusercontent.com/maximebertrand-dev/jalon/main/scripts/install.ps1 \| iex`      |

Same assistant in the terminal; `jalon-setup --yes --port 8080 --demo` for unattended installs (`--help` for options).

### Manual (Compose)

```bash
curl -O https://raw.githubusercontent.com/maximebertrand-dev/jalon/main/compose.yaml
curl -o .env https://raw.githubusercontent.com/maximebertrand-dev/jalon/main/.env.example
$EDITOR .env          # POSTGRES_PASSWORD, JALON_PUBLIC_URL
docker compose up -d  # → http://localhost:3000, setup wizard on first visit
```

Podman (`podman compose` or [Quadlet units](deploy/podman)) and Kubernetes ([Helm chart](deploy/helm/jalon)) are
supported — see [docs/deployment](docs/deployment).

### Connect Vigie in 30 seconds

1. In Jalon: **Project → Settings → Vigie integration → Connect Vigie**, copy the webhook URL.
2. In Vigie: **Notifications → Add a channel → Webhook**, paste the URL, click **Test**.
3. Optional: set the Vigie URL and status page slug to show live service health in the project header.

## Development

```bash
docker compose -f compose.dev.yaml up -d   # Postgres :5433 + Mailpit :8026
npm install && npm run db:migrate && npm run db:seed
npm run dev                                # demo@jalon.dev / demo-password
```

Stack: Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Radix UI · Drizzle ORM · PostgreSQL 17 · Zod · Vitest · Playwright.
See [CONTRIBUTING.md](CONTRIBUTING.md).

## Documentation

- [Sovereignty](docs/sovereignty.md) · [SecNumCloud readiness](docs/compliance/secnumcloud.md)
- [Product brief](docs/product.md) · [Architecture](docs/architecture.md) · [ADRs](docs/adr)
- [Vigie integration](docs/integrations/vigie.md) · [REST API](docs/api.md) · [Configuration](docs/configuration.md)
- Deployment: [Docker](docs/deployment/docker.md) · [Podman](docs/deployment/podman.md) · [Kubernetes](docs/deployment/kubernetes.md)

## Code signing policy

The installers are **not code-signed yet**: Windows SmartScreen shows a warning (click **More info → Run anyway**) and
macOS asks for confirmation. Verify downloads with the `SHA256SUMS` file published with each release. Status, roles,
privacy policy and verification steps: [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md).

## License

[AGPL-3.0](LICENSE)
