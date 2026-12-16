# jalon-setup

Interactive installer and manager for Jalon, compiled to a native executable for Windows, macOS and Linux
(Node.js [single executable application](https://nodejs.org/api/single-executable-applications.html) — nothing to install).

```bash
npm run installer:build   # dist/installer/jalon-setup.cjs  (node dist/installer/jalon-setup.cjs)
npm run installer:sea     # dist/installer/jalon-setup-<os>-<arch>[.exe] for the current OS
```

The Compose stack is bundled from the repository's `compose.yaml` at build time, so the installer always deploys
exactly what is documented. Release binaries are built in CI on each OS and attached to every GitHub release.
