# Next.js web UI (production, standalone output). Build from the repo root:
#   docker compose build web      (or: docker build -f apps/web/Dockerfile .)
# On Linux the native SWC compiler and Turbopack are used (no Smart App Control here).

FROM node:24-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @po/web

FROM deps AS build
COPY packages/shared packages/shared
COPY apps/web apps/web
# /api/* is rewritten to the API container. Rewrites are fixed at build time, so this is a build arg.
ARG API_ORIGIN=http://api:4000
ENV API_ORIGIN=${API_ORIGIN} NEXT_STANDALONE=true NEXT_TELEMETRY_DISABLED=1
RUN npm run build -w @po/web

FROM node:24-slim AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
# Standalone output traced from the repo root: server at apps/web/server.js, node_modules beside it.
COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /app/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
