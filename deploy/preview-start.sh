#!/bin/sh
set -eu

# Disco supplies the checkout SHA at runtime, including when the image is cached.
if [ -n "${DISCO_COMMIT:-}" ]; then
  printf '%s\n' "$DISCO_COMMIT" | grep -Eq '^[a-f0-9]{40}$'
  sed -i "s/\"commit\":\"[a-f0-9]*\"/\"commit\":\"$DISCO_COMMIT\"/" /srv/build-info.json
fi

exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
