# Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

## What is signed

| Artifact                                                              | Signed                          |
| --------------------------------------------------------------------- | ------------------------------- |
| Windows installer `Jalon-Setup-<version>-win-x64.exe` (desktop app)   | ✅ by SignPath Foundation       |
| Command-line installer `jalon-setup-windows-x64.exe`                  | not yet                         |
| macOS `.dmg`, Linux `AppImage` / `.deb`, container images, Helm chart | no (integrity via `SHA256SUMS`) |

Signed binaries are built exclusively by the [release workflow](.github/workflows/release.yml) on GitHub-hosted runners,
from the tagged source code of this repository. Nothing is built or signed on a personal machine. Every release is
approved manually in SignPath before it is signed.

## Team roles

This is a single-maintainer project.

| Role                     | Members                                                      |
| ------------------------ | ------------------------------------------------------------ |
| Committers and reviewers | [@maximebertrand-dev](https://github.com/maximebertrand-dev) |
| Approvers                | [@maximebertrand-dev](https://github.com/maximebertrand-dev) |

- Changes reach `main` only through pull requests that pass every required check (branch ruleset).
- Pull requests from people who are not committers are reviewed by a committer before being merged.
- All team members use multi-factor authentication for GitHub and SignPath.

## Privacy policy

This program will not transfer any information to other networked systems unless specifically requested by the user
or the person installing or operating it.

Details:

- **Jalon** (the web application) has no telemetry. Its only outbound request is the optional service-health panel,
  sent to a Vigie URL that an administrator configures explicitly.
- **The installer** downloads software only from the sources listed on its _Review changes_ screen, before anything
  happens and with the user's confirmation: the Jalon image (by default GitHub Container Registry), the PostgreSQL
  image (Docker Hub) and, for the Windows engine, Alpine Linux and its packages (by default `dl-cdn.alpinelinux.org`).
  All sources can be replaced by your own mirrors, or by an offline archive. Every action is written to a local journal.
- Those third-party services have their own privacy policies:
  [GitHub](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement),
  [Docker](https://www.docker.com/legal/docker-privacy-policy/),
  [Fastly (Alpine Linux CDN)](https://www.fastly.com/privacy).

## Verifying a download

- Signature: right-click the installer → _Properties_ → _Digital Signatures_ — the signer is **SignPath Foundation**.
- Integrity: every release publishes `SHA256SUMS`. Run `Get-FileHash .\Jalon-Setup-<version>-win-x64.exe` (Windows) or
  `sha256sum -c SHA256SUMS` (Linux, macOS) and compare.

## Reporting

Report a suspicious or mis-signed file privately through [GitHub security advisories](https://github.com/maximebertrand-dev/jalon/security/advisories/new),
see [SECURITY.md](SECURITY.md).
