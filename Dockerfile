# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt,sharing=locked \
    apt-get update && apt-get install -y --no-install-recommends \
      python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
COPY --link package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci

FROM deps AS build
ARG NEXT_PUBLIC_BASE_PATH=/apps/konfigurator-stanku
ARG NEXT_PUBLIC_SHARE_ORIGIN=https://share.propoj.app
ARG NEXT_PUBLIC_SHARE_PATH=/stanek
ENV NEXT_PUBLIC_BASE_PATH=$NEXT_PUBLIC_BASE_PATH
ENV NEXT_PUBLIC_SHARE_ORIGIN=$NEXT_PUBLIC_SHARE_ORIGIN
ENV NEXT_PUBLIC_SHARE_PATH=$NEXT_PUBLIC_SHARE_PATH
ENV NEXT_TELEMETRY_DISABLED=1
COPY --link . .
RUN npm run build

FROM node:22-bookworm-slim AS production
WORKDIR /app

RUN groupadd --system --gid 1001 nodejs \
  && useradd --system --uid 1001 --gid nodejs nextjs \
  && mkdir -p /data \
  && chown nextjs:nodejs /data

ARG NEXT_PUBLIC_BASE_PATH=/apps/konfigurator-stanku
ARG NEXT_PUBLIC_SHARE_ORIGIN=https://share.propoj.app
ARG NEXT_PUBLIC_SHARE_PATH=/stanek
ENV NEXT_PUBLIC_BASE_PATH=$NEXT_PUBLIC_BASE_PATH
ENV NEXT_PUBLIC_SHARE_ORIGIN=$NEXT_PUBLIC_SHARE_ORIGIN
ENV NEXT_PUBLIC_SHARE_PATH=$NEXT_PUBLIC_SHARE_PATH
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
ENV BOOTH_DB_PATH=/data/booth.db

COPY --from=build --chown=nextjs:nodejs /app/public ./public
COPY --from=build --chown=nextjs:nodejs /app/package.json ./package.json
COPY --from=build --chown=nextjs:nodejs /app/next.config.ts ./next.config.ts
COPY --from=build --chown=nextjs:nodejs /app/server.mjs ./server.mjs
COPY --from=build --chown=nextjs:nodejs /app/lib/live-locks.mjs ./lib/live-locks.mjs
COPY --from=build --chown=nextjs:nodejs /app/lib/live-ws-hub.mjs ./lib/live-ws-hub.mjs
COPY --from=build --chown=nextjs:nodejs /app/.next ./.next
COPY --from=build --chown=nextjs:nodejs /app/node_modules ./node_modules

COPY --link --chmod=755 docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

EXPOSE 3000
VOLUME ["/data"]

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "server.mjs"]
