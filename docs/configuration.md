# Configuration

| Variable                      | Default                                       | Description                                                                 |
| ----------------------------- | --------------------------------------------- | --------------------------------------------------------------------------- |
| `DATABASE_URL`                | `postgres://jalon:jalon@localhost:5433/jalon` | PostgreSQL 14+                                                              |
| `DATABASE_POOL_MAX`           | `10`                                          | Connections per process                                                     |
| `JALON_EDITION`               | `selfhosted`                                  | `saas` (open sign-up, landing page, SSRF guard) or `selfhosted`             |
| `JALON_PUBLIC_URL`            | `http://localhost:3000`                       | External URL (invitations, webhook URLs); `https://` enables secure cookies |
| `JALON_ALLOW_SIGNUP`          | edition default                               | Force open/closed sign-up                                                   |
| `JALON_BLOCK_PRIVATE_TARGETS` | `true` in SaaS                                | Reject server-side fetches (Vigie health) to private networks               |
| `JALON_SECURE_COOKIES`        | auto                                          | Force `Secure` cookies behind a TLS proxy                                   |
| `JALON_MIGRATE_ON_START`      | `false`                                       | `web` role runs migrations before starting                                  |
| `SMTP_URL` / `SMTP_FROM`      | —                                             | Invitation e-mails (logged when unset)                                      |
| `METRICS_TOKEN`               | —                                             | Bearer token for `/api/metrics`                                             |
| `JALON_SECRET_KEY`            | —                                             | Enables single sign-on; encrypts provider secrets (≥ 32 chars, keep it)     |
| `JALON_OIDC_ALLOW_HTTP`       | `false`                                       | Development and tests only: accept an identity provider over plain HTTP     |

Operator endpoints: `GET /api/health` (liveness), `GET /api/ready` (database migrated), `GET /api/metrics` (Prometheus:
tickets by status, projects, users, Vigie events received).
