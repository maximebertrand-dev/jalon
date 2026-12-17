# ADR 0006 — Single sign-on with OpenID Connect, per workspace

- Status: accepted
- Date: 2026-12-17

## Context

Organizations want their people to sign in with their identity provider (Keycloak, Google Workspace, Microsoft Entra
ID), and to make it mandatory. It is a SecNumCloud readiness gap (#17) and a Premium argument for the SaaS. Jalon
keeps its own sessions ([ADR 0003](0003-own-session-auth.md)); SSO only replaces the password step.

## Decision

- **OpenID Connect only** (authorization code + PKCE, `openid-client`), configured **per workspace** in the settings.
  This also covers self-hosted instances, which usually have one workspace. SAML is out of scope.
- **Secrets**: the provider's client secret and the sign-in state (state, nonce, PKCE verifier, in a 10-minute
  cookie) are sealed with AES-256-GCM using a new, optional `JALON_SECRET_KEY`. Without it, SSO is not offered and
  nothing else changes.
- **Account matching** by provider subject (`user_identities`, unique on issuer + subject). An existing account is
  linked by e-mail only if it is already a member of the workspace; otherwise the sign-in is refused. A proven
  identity from an allowed domain joins the workspace. New e-mails from allowed domains get an account.
- **Enforcement** is per workspace. A password sign-in is refused as soon as one of the user's workspaces requires SSO.
  Turning enforcement on requires the admin to have just signed in through this provider.
- **Break-glass** (asked explicitly): a per-workspace switch, **off by default**, plus a per-membership flag limited
  to owners and admins. Both are audited.
- In the SaaS edition, every request to a provider goes through the SSRF guard.

## Consequences

- ✅ Works with Keycloak, Google and Entra ID without provider-specific code (Entra's UPN is accepted as e-mail).
- ✅ A tenant's provider cannot take over another tenant's account.
- ⚠️ Domains are declared, not proven: a SaaS workspace could reserve accounts for a domain it does not own (it cannot
  reach existing accounts). DNS verification of domains is the next step if it becomes a problem.
- ⚠️ Changing `JALON_SECRET_KEY` makes stored client secrets unreadable; documented in `docs/sso.md`.
- ⚠️ SSO-created accounts have no password: removing SSO leaves them unable to sign in until it is configured again.
