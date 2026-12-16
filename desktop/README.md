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
| macOS   | `Jalon-Setup-<version>-mac-arm64.dmg`                                                               |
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

Unsigned Windows apps trigger SmartScreen ("Windows protected your PC") and macOS asks for confirmation on first
launch. Signing is wired in CI and turns on automatically when these repository secrets exist:

| Secret                         | Content                                         |
| ------------------------------ | ----------------------------------------------- |
| `WINDOWS_CERTIFICATE`          | Base64 of the code-signing certificate (`.pfx`) |
| `WINDOWS_CERTIFICATE_PASSWORD` | Its password                                    |

Options: an OV code-signing certificate (e.g. Certum's open-source developer certificate, Sectigo, DigiCert) or
Azure Artifact Signing. SmartScreen reputation then builds up as the signed installer gets downloaded.

The window icon and installer icons are generated from `renderer/logo.svg` with `node desktop/scripts/make-icons.mjs`.
