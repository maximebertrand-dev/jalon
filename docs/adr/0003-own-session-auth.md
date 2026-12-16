# ADR 0003 — In-house session authentication

- Status: accepted
- Date: 2026-12-15

## Context

We need email/password auth, multi-organization membership and an instance setup wizard, working offline (on-prem)
with no external identity provider.

## Decision

Implement database sessions ourselves: random 32-byte token in an `HttpOnly` cookie, SHA-256 hash as primary key,
sliding expiry; passwords hashed with Node's built-in `scrypt` (no native dependency). Authorization lives in a
small data access layer (`requireOrg`, `requireRole`, `requirePlatformAdmin`).

## Consequences

- ✅ No third-party service or native module; works air-gapped; sessions revocable server-side.
- ⚠️ We own the security surface: covered by unit tests, rate limiting and the [security policy](../../SECURITY.md).
- ➡️ SSO (OIDC/SAML) and 2FA are planned for v0.3 on top of the same session layer.
