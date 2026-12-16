# Deploy with Docker Compose

```bash
curl -O https://raw.githubusercontent.com/maximebertrand-dev/funny/main/compose.yaml
curl -o .env https://raw.githubusercontent.com/maximebertrand-dev/funny/main/.env.example
$EDITOR .env
docker compose up -d
```

Stack: `postgres` → `migrate` (one-shot) → `web`. App containers are read-only, non-root, with all capabilities dropped.

| Task          | Command                                                                       |
| ------------- | ----------------------------------------------------------------------------- |
| Upgrade       | `docker compose pull && docker compose up -d`                                 |
| Pin a version | `JALON_TAG=0.1.0` in `.env`                                                   |
| Logs          | `docker compose logs -f web`                                                  |
| Backup        | `docker compose exec postgres pg_dump -U jalon jalon > jalon-$(date +%F).sql` |
| Demo data     | `docker compose run --rm web seed`                                            |

## Next to Vigie

Run both stacks and attach them to a shared network so Vigie can reach Jalon's webhook internally:

```bash
docker network create ecosystem
# in each compose project, add to the web service:
#   networks: [default, ecosystem]
# and declare: networks: { ecosystem: { external: true } }
```

Then use `http://jalon-web-1:3000/api/integrations/vigie/<token>` as Vigie's webhook URL.
