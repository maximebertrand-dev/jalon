<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Jalon project notes

- Jalon is a standalone product (own repo, releases, database). Vigie integration happens only through the contracts in `docs/integrations/vigie.md` — never import Vigie code.
- Read `docs/architecture.md` and `docs/adr/` before structural changes.
- Every mutation resolves workspace ownership first (`requireRole()` + project/ticket scoped by `organizationId`); never trust ids from the client.
- Ticket writes go through `src/lib/ticket-service.ts` so numbering and history stay consistent.
- Schema changes: edit `src/lib/db/schema.ts`, then `npm run db:generate -- --name <change>`.
- Gates: `npm run lint && npm run typecheck && npm test`, plus `npx playwright test` for user flows.
