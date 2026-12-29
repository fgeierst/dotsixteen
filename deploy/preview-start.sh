#!/bin/sh
set -eu

# Disco supplies the checkout SHA at runtime, including when the image is cached.
if [ -n "${DISCO_COMMIT:-}" ]; then
  printf '%s\n' "$DISCO_COMMIT" | grep -Eq '^[a-f0-9]{40}$'
  sed -i "s/\"commit\":\"[a-f0-9]*\"/\"commit\":\"$DISCO_COMMIT\"/" /srv/build-info.json
  sed -i "s/name=\"build-commit\" content=\"[a-f0-9]*\"/name=\"build-commit\" content=\"$DISCO_COMMIT\"/" /srv/index.html
  sed -i "s/offline-page-[a-f0-9]\{16\}/offline-page-$DISCO_COMMIT/g" /srv/sw.js
  printf '\n// Disco commit %s\n' "$DISCO_COMMIT" >> /srv/sw.js
fi

exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
