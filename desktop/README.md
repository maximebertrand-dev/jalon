# Jalon desktop app

A graphical installer and manager for Jalon on Windows, macOS and Linux (Electron). It checks or installs
Docker/Podman, configures and starts Jalon, then lets you open, stop, update or uninstall it.

```bash
cd desktop
npm install
npm start          # run the app from source
npm run dist       # build the installer for the current OS into release/
node scripts/ui-test.mjs <screenshots-dir>   # end-to-end UI test of the packaged app (from the repo root)
```

Installers produced by CI and attached to every release:

| OS      | File                                                                                                |
| ------- | --------------------------------------------------------------------------------------------------- |
| Windows | `Jalon-Setup-<version>-win-x64.exe` (installer wizard, Start menu & desktop shortcuts, uninstaller) |
| macOS   | `Jalon-Setup-<version>-mac-arm64.dmg` (Apple Silicon), `Jalon-Setup-<version>-mac-x64.dmg` (Intel)   |
| Linux   | `Jalon-Setup-<version>-linux-x86_64.AppImage`, `.deb`                                               |

## Uninstalling

| What                                | How                                                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Jalon (containers, optionally data) | App → **Uninstall** (choose to keep projects and tickets), or `jalon-setup uninstall`                   |
| The desktop app — Windows           | _Settings → Apps → Jalon → Uninstall_. The uninstaller also offers to stop and remove Jalon (data kept) |
| The desktop app — macOS             | Use **Uninstall** in the app first, then move _Jalon_ to the Trash                                      |
| The desktop app — Linux             | `sudo apt remove jalon-desktop` (deb) or delete the AppImage                                            |

## Container engine and transparency

On **Windows**, the recommended engine is Jalon's own: a dedicated WSL 2 distribution named `jalon` (Alpine Linux,
checksum-verified, + open-source Docker Engine and Compose from the Alpine repositories). No Docker Desktop, no
account; it is isolated from other distributions and removed completely on uninstall. Existing Docker or Podman
installations can be used instead.

Before changing anything, the app shows the full list of actions (source, size, administrator rights) and waits for
confirmation. Every command and its output is shown live and written to `%LOCALAPPDATA%\Jalon\jalon-setup.log`.
Administrator actions use the standard UAC prompt. See [docs/sovereignty.md](../docs/sovereignty.md).

Requirements for the Jalon engine: Windows 10 2004+ / Windows 11, or Windows Server 2022+ (WSL 2 is turned on by the
installer if needed, which may require a restart). Reaching Jalon from other computers adds a port-forwarding and
firewall rule, listed in the plan and removed on uninstall.

## Code signing

The Windows installer is signed by the **SignPath Foundation** (free code signing for open-source projects), from the
release workflow, after manual approval of each release — see [CODE_SIGNING_POLICY.md](../CODE_SIGNING_POLICY.md).

Setup, once the project is accepted by SignPath Foundation:

| GitHub setting                          | Value                                                                      |
| --------------------------------------- | -------------------------------------------------------------------------- |
| Secret `SIGNPATH_API_TOKEN`             | API token of a SignPath user with _submitter_ rights on the signing policy |
| Variable `SIGNPATH_ORGANIZATION_ID`     | SignPath organization ID                                                   |
| Variable `SIGNPATH_PROJECT_SLUG`        | e.g. `jalon`                                                               |
| Variable `SIGNPATH_SIGNING_POLICY_SLUG` | e.g. `release-signing`                                                     |

**Current status: not enabled** — the installer is published unsigned and SmartScreen shows a warning (More info → Run anyway). Nothing else changes once the secret is added.

The window icon and installer icons are generated from `renderer/logo.svg` with `node desktop/scripts/make-icons.mjs`.
