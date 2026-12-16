#!/bin/sh
set -eu

role="${1:-web}"
[ "$#" -gt 0 ] && shift

case "$role" in
  web)
    if [ "${JALON_MIGRATE_ON_START:-false}" = "true" ]; then
      node dist/scripts/migrate.js
    fi
    exec node server.js "$@"
    ;;
  migrate)
    exec node dist/scripts/migrate.js "$@"
    ;;
  seed)
    exec node dist/scripts/seed.js "$@"
    ;;
  all)
    # Single-container mode for evaluation: migrate, then serve.
    node dist/scripts/migrate.js
    exec node server.js "$@"
    ;;
  *)
    exec "$role" "$@"
    ;;
esac
