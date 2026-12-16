# Sovereignty

Jalon is designed so that an organisation keeps full control over where it runs, where its data lives and where its
software comes from.

## At runtime: no external dependency

| Topic                          | Status                                                                                                                                              |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Telemetry, analytics, tracking | **None.** `NEXT_TELEMETRY_DISABLED=1` is set in the image; the app sends nothing anywhere.                                                          |
| Third-party calls              | **None by default.** The only outbound request is the optional Vigie health panel, to a Vigie URL you configure (SSRF-guarded in the SaaS edition). |
| Fonts, scripts, CDNs           | Bundled in the image at build time; browsers load nothing from third-party domains.                                                                 |
| Accounts                       | No vendor account, licence server or activation.                                                                                                    |
| Data                           | PostgreSQL on infrastructure you choose. Export at any time: REST API, `pg_dump` (one click in the desktop app).                                    |

## Supply chain: every component is open source and replaceable

| Component                                      | Licence            | Source you can change                                                                                                                                                   |
| ---------------------------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Jalon                                          | AGPL-3.0           | Build it yourself from this repository (`Dockerfile`)                                                                                                                   |
| Jalon image                                    | —                  | `JALON_IMAGE` / desktop app _Software sources_ → your own registry or mirror; or the **offline archive** `jalon-image-<version>-<arch>.tar.gz` attached to each release |
| PostgreSQL 17                                  | PostgreSQL licence | Any registry mirror of `postgres:17-alpine`, or an external managed database                                                                                            |
| Windows engine: Alpine Linux                   | MIT / GPL          | Mirror configurable in the desktop app (any Alpine mirror, including an internal one)                                                                                   |
| Windows engine: Docker Engine (Moby) + Compose | Apache-2.0         | Installed from Alpine packages; no Docker Desktop, no Docker account                                                                                                    |
| macOS / Linux engine                           | —                  | Your existing Docker Engine or Podman (both open source)                                                                                                                |

Integrity: the Alpine base image is pinned and verified against its SHA-256 before use; every release publishes
`SHA256SUMS` for installers, charts and offline archives.

## Transparency on desktops

The desktop installer never changes the machine silently:

1. It shows the **full list of changes** (what, where, size, source, administrator rights needed) and waits for
   explicit confirmation.
2. Every command and its output is **streamed live** and written to a plain-text journal
   (`%LOCALAPPDATA%\Jalon\jalon-setup.log` on Windows).
3. Administrator actions (turning WSL on, opening a network port) go through the **standard Windows UAC prompt**.
4. **Uninstall removes everything it added**: containers, the `jalon` WSL environment, downloads, firewall and
   port-forwarding rules — with an option to back up the data first.

## Air-gapped installation

1. Download from a connected machine: the desktop installer or `compose.yaml`, `jalon-image-<version>-amd64.tar.gz`
   and `postgres:17-alpine` (`docker save postgres:17-alpine | gzip > postgres.tar.gz`), and `SHA256SUMS`.
2. Verify: `sha256sum -c SHA256SUMS`.
3. On the target: `docker load -i jalon-image-….tar.gz` (or _Software sources → Offline install_ in the desktop app),
   then `docker compose up -d`.

The Windows engine additionally needs an Alpine package mirror reachable from the machine (an internal mirror works).
