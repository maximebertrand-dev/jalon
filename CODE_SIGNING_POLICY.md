# Code signing policy

**Current status: Jalon's installers are not code-signed yet.** Windows SmartScreen therefore shows a warning the
first time you run the installer, and macOS asks for confirmation. Verify your download with the published checksums
(see below) before running it.

Signing through [SignPath Foundation](https://signpath.org) (free code signing for open-source projects) is prepared in
the release workflow and will be enabled once the project is accepted. This page will then name the signer and the
attribution.

## What will be signed

| Artifact                                                              | Planned                         |
| --------------------------------------------------------------------- | ------------------------------- |
| Windows installer `Jalon-Setup-<version>-win-x64.exe` (desktop app)   | ✅                              |
| Command-line installer `jalon-setup-windows-x64.exe`                  | later                           |
| macOS `.dmg`, Linux `AppImage` / `.deb`, container images, Helm chart | no (integrity via `SHA256SUMS`) |

Release binaries are built exclusively by the [release workflow](.github/workflows/release.yml) on GitHub-hosted
runners, from the tagged source code of this repository. Nothing is built on a personal machine.

## Running an unsigned installer

- **Windows**: SmartScreen shows "Windows protected your PC". Click **More info**, check that the file name matches
  what you downloaded from the official [Releases page](https://github.com/maximebertrand-dev/jalon/releases), then
  **Run anyway**.
- **macOS**: right-click the app → **Open**, then confirm.

## Verifying a download

Every release publishes `SHA256SUMS`, computed by the release workflow:

- Windows (PowerShell): `Get-FileHash .\Jalon-Setup-<version>-win-x64.exe` and compare with the line in `SHA256SUMS`.
- Linux / macOS: `sha256sum -c SHA256SUMS --ignore-missing`.

## Team roles

This is a single-maintainer project.

| Role                     | Members                                                      |
| ------------------------ | ------------------------------------------------------------ |
| Committers and reviewers | [@maximebertrand-dev](https://github.com/maximebertrand-dev) |
| Approvers                | [@maximebertrand-dev](https://github.com/maximebertrand-dev) |

- Changes reach `main` only through pull requests that pass every required check (branch ruleset).
- Pull requests from people who are not committers are reviewed by a committer before being merged.

## Privacy policy

This program will not transfer any information to other networked systems unless specifically requested by the user
or the person installing or operating it.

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

## Reporting

Report a suspicious file privately through
[GitHub security advisories](https://github.com/maximebertrand-dev/jalon/security/advisories/new), see
[SECURITY.md](SECURITY.md).
