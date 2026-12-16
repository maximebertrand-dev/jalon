# SecNumCloud — readiness assessment

> **Scope.** SecNumCloud is a qualification issued by ANSSI to **cloud service providers** (the operator, its
> infrastructure, staff and processes). Software cannot be "SecNumCloud certified" by itself. This document assesses
> whether Jalon can be **operated as a service hosted on a SecNumCloud-qualified platform** without creating a
> non-compliance, and lists what the software provides, what the hosting provider provides, and the remaining gaps.
> It is a working document, not a legal opinion; validate it with your security officer and your provider.

## Summary

|                                                                                                 |                                    |
| ----------------------------------------------------------------------------------------------- | ---------------------------------- |
| Runs entirely on the provider's infrastructure, no runtime dependency on a non-EU service       | ✅                                 |
| Can be built, mirrored and deployed without any non-EU service (offline archives, own registry) | ✅                                 |
| Hardened containers, least privilege, Kubernetes-native                                         | ✅                                 |
| Audit trail, RBAC, data export / reversibility                                                  | ✅ (with gaps below)               |
| Strong authentication (MFA / SSO)                                                               | ⚠️ planned                         |
| Centralised security logging (SIEM export)                                                      | ⚠️ planned                         |
| Automated encrypted backups                                                                     | ⚠️ delegated to the provider today |

## Requirement mapping

| Area                                     | Provided by Jalon                                                                                                                                                      | Provided by the qualified host / operator                                                                            |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Data location & extraterritorial law** | No call to external services; no telemetry; all components open source and self-hostable                                                                               | EU hosting, provider governance free from non-EU control (core of the qualification)                                 |
| **Software supply chain**                | Open-source stack; reproducible build (`Dockerfile`); SBOM and provenance attestations at build; `SHA256SUMS`; offline image archives; Dependabot, CodeQL, Trivy in CI | Mirror images into a registry hosted on the qualified platform; verify checksums; run its own vulnerability scanning |
| **Hardening**                            | Non-root, read-only root filesystem, all Linux capabilities dropped, `no-new-privileges`, seccomp `RuntimeDefault`, no service-account token, health/readiness probes  | Hardened nodes, network segmentation, ANSSI container recommendations at platform level                              |
| **Encryption in transit**                | `Secure` / `HttpOnly` / `SameSite` session cookies when served over HTTPS                                                                                              | TLS termination (ingress), certificate management                                                                    |
| **Encryption at rest**                   | Secrets stored hashed (passwords scrypt, API keys, invitation and webhook tokens SHA-256)                                                                              | Encrypted volumes / managed PostgreSQL with encryption at rest, key management (HSM)                                 |
| **Identity & access**                    | Organisation isolation, roles (owner/admin/member), platform admin, session revocation on password change, rate-limited login                                          | Bastion / admin access controls for operators                                                                        |
| **Traceability**                         | Audit log per workspace (who did what, when), full ticket history                                                                                                      | Collection and retention of platform and application logs                                                            |
| **Availability**                         | Stateless web tier, HPA, PDB, rolling updates with advisory-locked migrations                                                                                          | Multi-zone infrastructure, PostgreSQL HA                                                                             |
| **Reversibility**                        | REST API, `pg_dump` export (one click on desktops), open data model, AGPL source                                                                                       | Contractual reversibility clauses                                                                                    |
| **Vulnerability management**             | Security policy and private disclosure (`SECURITY.md`), automated dependency updates, code scanning                                                                    | Patch management of the platform, security watch                                                                     |

## Gaps and roadmap

| Gap                                                                               | Tracking |
| --------------------------------------------------------------------------------- | -------- |
| Multi-factor authentication (TOTP / WebAuthn)                                     | #36      |
| SSO (OIDC / SAML) with the customer's identity provider                           | #17      |
| Audit and security log export (syslog / OpenTelemetry) to a SIEM                  | #37      |
| Scheduled, encrypted, off-site backups with restore tests                         | #38      |
| Image signature verifiable without a public transparency log (offline cosign key) | #39      |
| Configurable session lifetime and password policy                                 | #40      |

## Deploying on a qualified platform

1. Mirror `jalon` and `postgres` images into the provider's registry (or load the offline archives).
2. Deploy with the Helm chart: `postgresql.enabled=false` and a managed, encrypted PostgreSQL from the provider;
   `secrets.existingSecret` managed by the provider's secret store; ingress with TLS.
3. Set `JALON_EDITION=selfhosted` (sign-up closed) or `saas` with your own sign-up policy.
4. Forward application logs to the provider's log platform; schedule database backups.
