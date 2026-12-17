# ADR 0005 — Planning views: Gantt, agile reports and SWOT

- Status: accepted
- Date: 2026-12-17

## Context

The product brief listed Gantt charts as a non-goal ("Jalon stays small on purpose"). Users asked for them anyway,
along with agile reports and a SWOT analysis, and could not find any of them. Leads plan against dates (launches,
contract deadlines) as much as against sprints, and a board alone does not show that.

## Decision

- Three project tabs, next to Board, List and Sprints: **Gantt**, **Agile** and **SWOT**.
- **Gantt**: tickets get an optional `start_date` (next to `due_date`) and an optional milestone. A ticket without
  dates is drawn with its sprint's dates (hatched), and gets its own dates as soon as it is moved. Bars are moved and
  resized with the mouse or the keyboard; every change goes through `updateTicketField`, so it lands in the ticket
  history.
- **Milestones** (`milestones` table, a "jalon") are dated checkpoints with progress computed from linked tickets.
- **Agile**: burndown of the active sprint, velocity of the last 8 completed sprints, lead time, throughput and work in
  progress. Computed at request time from `tickets` (`estimate`, `completed_at`): no snapshot table, no worker.
- **SWOT** (`swot_items` table): four shared lists per project; an item can become a backlog ticket, linked back.
- Charts are hand-drawn SVG in the app's tokens; no chart library.
- Still out of scope: dependencies between tickets, critical path, resource levelling, portfolio views.

## Consequences

- ✅ The views reuse existing data (sprints, estimates, completion dates): nothing to fill in before they are useful.
- ✅ No new dependency, no background job; the single-image deployment is unchanged.
- ⚠️ The burndown uses the sprint's _current_ tickets: work removed from a sprint disappears from its history. A daily
  snapshot table would fix that if teams need it (new ADR).
- ⚠️ Velocity counts tickets still attached to a completed sprint; unfinished ones move to the next sprint on completion,
  which is the expected behaviour.
