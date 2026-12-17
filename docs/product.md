# Product brief

## Problem

Small product teams need a single place to plan and track work. Heavyweight tools (configurable workflows, dozens of
fields, plugins) slow them down; spreadsheets and chat threads lose context. Meanwhile, production incidents live in a
separate monitoring tool, so follow-up work ("fix the root cause", "add a test") is often forgotten.

## Value proposition

> Just what a team needs to ship — tickets, board, list, sprints, a Gantt chart with milestones, agile reports and a
> SWOT — with production incidents from Vigie landing in the backlog automatically.

## Personas

| Persona                        | Need                                                                        |
| ------------------------------ | --------------------------------------------------------------------------- |
| **Developer**                  | See what to do next, update tickets in two clicks, never leave the keyboard |
| **Tech lead / PM**             | Plan sprints and dates, see progress and blockers, keep a clean backlog     |
| **On-call / SRE** (Vigie user) | Every outage tracked as a ticket with its timeline, closed on recovery      |
| **Sysadmin**                   | Self-host it next to Vigie with Docker, Podman or Kubernetes                |

## Scope

### v0.1 — MVP

Workspaces, roles, invitations · projects with keys · tickets (type, status, priority, assignee, labels, estimate,
due date, Markdown) · board with drag & drop · filterable list · sprints · comments & history · "My work" · Vigie
webhook + health panel · REST API · admin console · Docker / Podman / Helm packaging.

### v0.2

Notifications (e-mail on assignment/mention) · @mentions · saved views · ticket relations (blocks / relates) · bulk edit · i18n FR.

### v0.4 — planning ([ADR 0005](adr/0005-planning-views.md))

Gantt chart (start/due dates, drag to reschedule, sprint lane) · milestones · agile reports (burndown, velocity,
lead time, throughput, WIP) · SWOT analysis with items turned into tickets.

### v0.5 — single sign-on

OpenID Connect per workspace (Keycloak, Google, Entra ID), required SSO, emergency password access for selected
admins ([docs/sso.md](sso.md)).

### Later

Attachments (S3-compatible) · GitHub/GitLab link (PR ↔ ticket) · ticket dependencies on the Gantt chart.

## Non-goals

Custom workflows per project, time tracking, resource levelling, portfolio management — Jalon stays small on purpose.
