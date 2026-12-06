# syntax=docker/dockerfile:1

FROM node:22-alpine AS builder
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@10.28.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

RUN pnpm install --frozen-lockfile --ignore-scripts

COPY packages/shared packages/shared
COPY apps/api apps/api
COPY apps/web apps/web
COPY docs docs
COPY scripts scripts

# Optional public Vite vars for split deployments (empty defaults use same-origin /api/v1)
ARG VITE_API_BASE_URL=
ARG VITE_SOCKET_URL=
ARG VITE_LIVEKIT_URL=
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_SOCKET_URL=${VITE_SOCKET_URL}
ENV VITE_LIVEKIT_URL=${VITE_LIVEKIT_URL}

RUN pnpm build && pnpm check:secrets

FROM node:22-alpine AS runner
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@10.28.0 --activate

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4000
ENV SERVE_WEB_DIST=true
ENV USE_IN_MEMORY_DB=false

COPY --from=builder /app/package.json /app/pnpm-lock.yaml /app/pnpm-workspace.yaml ./
COPY --from=builder /app/packages/shared/package.json packages/shared/
COPY --from=builder /app/packages/shared/dist packages/shared/dist
COPY --from=builder /app/apps/api/package.json apps/api/
COPY --from=builder /app/apps/api/dist apps/api/dist
COPY --from=builder /app/apps/web/package.json apps/web/
COPY --from=builder /app/apps/web/dist apps/web/dist
COPY --from=builder /app/docs docs

RUN pnpm install --frozen-lockfile --prod --ignore-scripts && chown -R node:node /app

USER node
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/api/v1/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "apps/api/dist/server.js"]
