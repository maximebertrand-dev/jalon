# Product brief

## Problem

Small product teams need a single place to plan and track work. Heavyweight tools (configurable workflows, dozens of
fields, plugins) slow them down; spreadsheets and chat threads lose context. Meanwhile, production incidents live in a
separate monitoring tool, so follow-up work ("fix the root cause", "add a test") is often forgotten.

## Value proposition

> Just what a team needs to ship — tickets, board, list, sprints — with production incidents from Vigie landing in the
> backlog automatically.

## Personas

| Persona                        | Need                                                                        |
| ------------------------------ | --------------------------------------------------------------------------- |
| **Developer**                  | See what to do next, update tickets in two clicks, never leave the keyboard |
| **Tech lead / PM**             | Plan sprints, see progress and blockers, keep a clean backlog               |
| **On-call / SRE** (Vigie user) | Every outage tracked as a ticket with its timeline, closed on recovery      |
| **Sysadmin**                   | Self-host it next to Vigie with Docker, Podman or Kubernetes                |

## Scope

### v0.1 — MVP

Workspaces, roles, invitations · projects with keys · tickets (type, status, priority, assignee, labels, estimate,
due date, Markdown) · board with drag & drop · filterable list · sprints · comments & history · "My work" · Vigie
webhook + health panel · REST API · admin console · Docker / Podman / Helm packaging.

### v0.2

Notifications (e-mail on assignment/mention) · @mentions · saved views · ticket relations (blocks / relates) · bulk edit · i18n FR.

### v0.3

Attachments (S3-compatible) · GitHub/GitLab link (PR ↔ ticket) · burndown chart · SSO (OIDC).

## Non-goals

Custom workflows per project, time tracking, Gantt charts, portfolio management — Jalon stays small on purpose.
