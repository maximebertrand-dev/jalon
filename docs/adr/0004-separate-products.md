# ADR 0004 — Jalon is a separate product from Vigie

- Status: accepted
- Date: 2026-12-16

## Context

Jalon (project management) and Vigie (monitoring) belong to the same ecosystem and are often deployed together, but
have different users, release cadences and data.

## Decision

- Separate repositories, CI pipelines, releases, images, Helm charts and databases.
- Integration only through public contracts: Vigie's generic webhook payload (inbound to Jalon) and Vigie's public
  status JSON (read by Jalon). Payloads are validated with permissive Zod schemas (unknown fields ignored).
- Jalon started from Vigie's skeleton (auth, design system, packaging) as a **copy**, not a shared package; each app may
  diverge freely.

## Consequences

- ✅ Either product can be adopted, upgraded or rolled back alone.
- ✅ No cross-repo build coupling.
- ⚠️ Shared UI/auth code is duplicated; if divergence becomes costly, extract a versioned package (new ADR).
- ⚠️ Contract changes in Vigie's webhook must stay backward compatible; Jalon's tests pin the expected payload.
