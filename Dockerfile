# syntax=docker/dockerfile:1

FROM node:24-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN npm install -g pnpm@12.16.1
WORKDIR /app

# ---- Build Stage ----
FROM base AS builder
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/engine/package.json ./packages/engine/
COPY packages/protocol/package.json ./packages/protocol/
COPY apps/server/package.json ./apps/server/
COPY apps/web/package.json ./apps/web/

RUN pnpm install --frozen-lockfile

COPY packages ./packages
COPY apps ./apps
COPY scripts ./scripts

RUN pnpm build

# Prepare production-only node_modules for server runtime
FROM base AS prod-deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/engine/package.json ./packages/engine/
COPY packages/protocol/package.json ./packages/protocol/
COPY apps/server/package.json ./apps/server/
COPY apps/web/package.json ./apps/web/

RUN pnpm install --frozen-lockfile --prod

# ---- Runtime Stage ----
FROM node:24-slim AS runtime
WORKDIR /app

# Install ca-certificates for HTTPS/Litestream R2 and optional Litestream binary
ARG LITESTREAM_VERSION=v0.3.13
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl tar \
  && ARCH="$(dpkg --print-architecture)" \
  && case "$ARCH" in \
       amd64) LS_ARCH="amd64" ;; \
       arm64) LS_ARCH="arm64" ;; \
       *) LS_ARCH="" ;; \
     esac \
  && if [ -n "$LS_ARCH" ]; then \
       curl -fsSL "https://github.com/benbjohnson/litestream/releases/download/${LITESTREAM_VERSION}/litestream-${LITESTREAM_VERSION}-linux-${LS_ARCH}.tar.gz" \
         | tar -xz -C /usr/local/bin litestream; \
     fi \
  && apt-get purge -y --auto-remove curl \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3001
ENV SERVE_STATIC_WEB=true
ENV TRUST_PROXY=true
ENV TALO_DB_PATH=/data/talo.sqlite

COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=prod-deps /app/packages/engine/node_modules ./packages/engine/node_modules
COPY --from=prod-deps /app/packages/protocol/node_modules ./packages/protocol/node_modules
COPY --from=prod-deps /app/apps/server/node_modules ./apps/server/node_modules

COPY package.json pnpm-workspace.yaml ./
COPY packages/engine/package.json ./packages/engine/
COPY packages/protocol/package.json ./packages/protocol/
COPY apps/server/package.json ./apps/server/

COPY --from=builder /app/packages/engine/dist ./packages/engine/dist
COPY --from=builder /app/packages/protocol/dist ./packages/protocol/dist
COPY --from=builder /app/apps/server/dist ./apps/server/dist
COPY --from=builder /app/apps/web/dist ./apps/web/dist

COPY litestream.yml ./litestream.yml
COPY scripts/docker-entrypoint.sh ./scripts/docker-entrypoint.sh
RUN sed -i 's/\r$//' ./scripts/docker-entrypoint.sh \
  && chmod +x ./scripts/docker-entrypoint.sh \
  && mkdir -p /data /tmp/talo \
  && chown -R node:node /app /data /tmp/talo

USER node

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3001) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["sh", "scripts/docker-entrypoint.sh"]
