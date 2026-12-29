FROM node:26-bookworm-slim AS build
WORKDIR /app
COPY . .
RUN npm ci
ARG VITE_SITE=https://main.dotsixteen.de
ARG VITE_HOSTING="Hosted in EU"
ARG VITE_BUILD_COMMIT
RUN npm run build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist/ /srv/
COPY deploy/preview-start.sh /usr/local/bin/preview-start
CMD ["sh", "/usr/local/bin/preview-start"]
