# Contributing to Jalon

Thanks for your interest! This guide explains how we work.

## Workflow

We use **trunk-based development** with short-lived branches:

1. Pick (or open) an issue. Every change is tracked by an issue attached to a milestone.
2. Branch from `main`: `feat/<issue>-short-name`, `fix/<issue>-…`, `docs/…`, `ci/…`.
3. Open a pull request early (draft is fine). The PR title must follow
   [Conventional Commits](https://www.conventionalcommits.org) — it becomes the squash-commit message
   and drives the changelog.
4. CI must be green: lint, typecheck, unit tests, E2E, Helm validation and image build.
5. PRs are **squash-merged**; the branch is deleted automatically.

Releases are fully automated by [release-please](https://github.com/googleapis/release-please): merging the
release PR tags a SemVer version, publishes the multi-arch image to GHCR and pushes the Helm chart.

| Commit type                  | Changelog section | Version bump (pre-1.0)  |
| ---------------------------- | ----------------- | ----------------------- |
| `feat`                       | Features          | minor                   |
| `fix`/`perf`                 | Bug fixes         | patch                   |
| `feat!` / `BREAKING CHANGE:` | —                 | minor (major after 1.0) |

## Local setup

```bash
docker compose -f compose.dev.yaml up -d   # Postgres :5433 + Mailpit (http://localhost:8026)
npm install
npm run db:migrate
npm run db:seed                            # optional demo data (demo@jalon.dev / demo-password)
npm run dev                                # http://localhost:3000

```

Set `VIGIE_EDITION=saas` to work on SaaS-only features (sign-up, plans, landing page).

## Quality gates

```bash
npm run lint
npm run typecheck
npm test                 # Vitest unit tests (src/**/*.test.ts)
npx playwright test      # E2E against a running app (E2E_BASE_URL)
```

## Database changes

Edit `src/lib/db/schema.ts`, then run `npm run db:generate -- --name <change>` and commit the generated
SQL in `drizzle/`. Migrations must be backward compatible with the previous release (expand → migrate → contract),
because web pods of version N and N+1 run side by side during rolling updates.

## Architecture decisions

Significant decisions are recorded as ADRs in [`docs/adr`](docs/adr). Propose a new one in your PR when you
introduce a dependency, change a protocol, or alter the deployment model.
