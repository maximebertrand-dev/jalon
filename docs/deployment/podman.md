# Deploy with Podman

`podman compose up -d` works with [`compose.yaml`](../../compose.yaml).

For a rootless systemd setup with Quadlet (Podman ≥ 5):

```bash
mkdir -p ~/.config/containers/systemd ~/.config/jalon
cp deploy/podman/*.container deploy/podman/*.network deploy/podman/*.volume ~/.config/containers/systemd/
cp deploy/podman/jalon.env.example ~/.config/jalon/jalon.env && $EDITOR ~/.config/jalon/jalon.env
systemctl --user daemon-reload
systemctl --user start jalon-web
loginctl enable-linger "$USER"
```

| Task    | Command                                                          |
| ------- | ---------------------------------------------------------------- |
| Logs    | `journalctl --user -u jalon-web -f`                              |
| Upgrade | `podman auto-update`                                             |
| Backup  | `podman exec jalon-postgres pg_dump -U jalon jalon > backup.sql` |
