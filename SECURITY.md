# Security policy

## Supported versions

Only the latest minor release receives security fixes before 1.0.

## Reporting a vulnerability

**Do not open a public issue.** Use [GitHub private vulnerability reporting](https://github.com/maximebertrand-dev/jalon/security/advisories/new).
You will get an acknowledgement within 72 hours and a remediation plan within 7 days.

## Security model (summary)

- Passwords hashed with scrypt (N=2¹⁷, r=8, p=1); sessions are opaque random tokens stored as SHA-256 hashes, `HttpOnly`, `SameSite=Lax`, `Secure` over HTTPS.
- API keys and invitation tokens are stored hashed; secrets are shown once.
- Every tenant query is scoped by organization in the data access layer; roles: owner > admin > member.
- SaaS edition blocks server-side fetches (Vigie health panel) to private/loopback/link-local networks (SSRF protection).
- Inbound Vigie webhooks are authenticated by a 192-bit secret in the URL, stored hashed, rotatable at any time.
- Containers run as non-root with a read-only root filesystem and all capabilities dropped.
- Login and sign-up are rate limited per IP (in-memory; put a shared limiter or WAF in front of multi-replica deployments).
