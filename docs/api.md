# REST API

Create a key in **Settings → API keys** and send it as a Bearer token.

```bash
export JALON_URL=https://projects.example.com JALON_API_KEY=jl_…
```

| Method & path                                                                              | Description                                                                                                                          |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/v1/projects`                                                                     | Projects with open/done counts                                                                                                       |
| `GET /api/v1/tickets?project=WEB&status=todo,in_progress&priority=urgent&type=bug&q=login` | List tickets                                                                                                                         |
| `POST /api/v1/tickets`                                                                     | Create: `{ "project": "WEB", "title": "…", "description?", "type?", "status?", "priority?", "estimate?", "startDate?", "dueDate?" }` |
| `GET /api/v1/tickets/WEB-42`                                                               | Ticket with comments                                                                                                                 |
| `PATCH /api/v1/tickets/WEB-42`                                                             | Update `title`, `description`, `type`, `status`, `priority`, `estimate`, `startDate`, `dueDate`                                      |

```bash
curl -X POST -H "Authorization: Bearer $JALON_API_KEY" -H "content-type: application/json" \
  -d '{"project":"WEB","title":"Nightly build failed","type":"bug","priority":"high"}' \
  $JALON_URL/api/v1/tickets

curl -X PATCH -H "Authorization: Bearer $JALON_API_KEY" -H "content-type: application/json" \
  -d '{"status":"done"}' $JALON_URL/api/v1/tickets/WEB-42
```

Errors: `{ "error": { "code": "…", "message": "…" } }` with 401, 404, 422.

Changes made through the API appear in ticket history as "API".
