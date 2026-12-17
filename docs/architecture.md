# Architecture

## Components

| Component      | Entry point                      | Responsibility                                                |
| -------------- | -------------------------------- | ------------------------------------------------------------- |
| **web**        | `server.js` (Next.js standalone) | UI, Server Actions, REST API, Vigie webhook, health & metrics |
| **migrate**    | `dist/scripts/migrate.js`        | Applies SQL migrations from `drizzle/` under an advisory lock |
| **PostgreSQL** | —                                | Single source of truth                                        |

One image, roles selected by the container command (`web` · `migrate` · `seed` · `all`). There is no background
worker: every write happens in a request.

## Source layout

```
src/
  app/
    (auth)/                    login, signup, setup wizard, invitations, onboarding
    (dashboard)/               My work, projects, project board/list/sprints/gantt/agile/swot/settings, ticket page,
                               settings, admin
    api/                       health, ready, metrics, integrations/vigie/[token], v1 (projects, tickets)
  actions/                     Server Actions — re-check auth and workspace ownership on every call
  components/                  UI kit + ticket visuals (status, priority, type, avatar, labels), Markdown
  lib/
    auth/                      sessions and data access layer (requireOrg / requireRole)
    sso.ts, sso-policy.ts      OpenID Connect sign-in; account matching and enforcement rules (pure, unit-tested)
    ticket-service.ts          ticket creation (atomic numbering), field updates with history, labels
    vigie.ts                   webhook contract, event → ticket mapping, health fetch
    queries.ts                 read models (board, list, ticket, my work, admin)
    planning-queries.ts        read models of the Gantt chart, agile reports and SWOT
    planning.ts                Gantt dates, burndown, velocity and lead time (pure, unit-tested)
    tickets.ts                 workflow constants, key parsing, fractional ordering, sprint progress (pure)
```

## Key design points

- **Ticket numbers**: `projects.ticket_counter` is incremented and the ticket inserted in the same transaction, so
  concurrent creations never collide (`UNIQUE (project_id, number)`).
- **Board ordering**: fractional `sort_order`; moving a card rewrites only that card.
- **History**: every field change writes `ticket_activity` (actor or integration label), rendered with comments on one timeline.
- **Tenancy**: `organization_id` on projects; tickets, sprints, labels and integrations are reached through their
  project, and every action resolves ownership through the workspace before writing.
- **Integrations** are isolated in `lib/vigie.ts` behind a Zod contract; see [integrations/vigie.md](integrations/vigie.md).

Decisions: [ADR 0002](adr/0002-dynamic-rendering.md) (request-time rendering), [ADR 0003](adr/0003-own-session-auth.md)
(sessions), [ADR 0004](adr/0004-separate-products.md) (separate product from Vigie), [ADR 0005](adr/0005-planning-views.md)
(planning views), [ADR 0006](adr/0006-single-sign-on.md) (single sign-on).
