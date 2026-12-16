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
