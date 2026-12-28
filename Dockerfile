FROM node:26-bookworm-slim AS build
WORKDIR /app
COPY . .
RUN npm ci
ARG VITE_SITE=https://main.dotsixteen.de
ARG VITE_HOSTING="Hosted in EU"
ARG VITE_BUILD_COMMIT
# Disco checks out the deployed commit with a detached HEAD. Copying HEAD also
# makes each commit part of the Docker cache key, even for docs-only changes.
RUN commit="$VITE_BUILD_COMMIT"; \
    if [ -z "$commit" ] && [ -f .git/HEAD ]; then \
      commit="$(cat .git/HEAD)"; \
      case "$commit" in ref:*) commit=;; esac; \
    fi; \
    VITE_BUILD_COMMIT="$commit" npm run build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist/ /srv/
