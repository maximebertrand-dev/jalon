# ADR 0002 — Request-time rendering, Cache Components disabled

- Status: accepted
- Date: 2026-12-15

## Context

Next.js 16 offers Cache Components (`cacheComponents: true`), which prerenders a static shell and requires every
uncached data access to sit behind `<Suspense>`. Almost every Jalon page is per-tenant, per-user and live
(monitor states change every few seconds). Builds also happen in CI without a database.

## Decision

Disable `cacheComponents` and render every route at request time (`export const dynamic = "force-dynamic"` in the
root layout). Freshness is handled by `router.refresh()` polling on live views and `revalidatePath` after mutations.

## Consequences

- ✅ Simple mental model, no build-time database access, identical behaviour in all deployment targets.
- ⚠️ Public status pages are rendered per request; they are cheap (a few indexed queries) and can be cached by a CDN
  for ~30–60 s if needed. Revisit with `use cache` for status pages if traffic requires it.
