# NestJS API + extraction worker. Build from the repo root:
#   docker compose build api      (or: docker build -f apps/api/Dockerfile .)
# Secrets (GEMINI_API_KEY) come from the environment at run time, never from the image.

FROM node:24-slim AS deps
# Prisma's schema engine (used by `migrate deploy`) needs OpenSSL, which the slim image lacks.
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
# Workspace manifests first, so dependency layers are cached until a package.json or the lockfile changes.
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# Dev dependencies stay: the Prisma CLI runs `migrate deploy` when the container starts.
RUN npm ci --workspace @po/api && mkdir -p apps/api/node_modules

FROM deps AS build
COPY packages/shared packages/shared
COPY apps/api apps/api
# prisma.config.ts needs a DATABASE_URL to load; generate does not connect to it.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npm run build -w @po/api

FROM node:24-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/package.json ./
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /app/apps/api/dist ./apps/api/dist
# node_modules/@po/shared links here: code shared with the web app (money parsing, schemas).
COPY --from=build /app/packages/shared/package.json ./packages/shared/
COPY --from=build /app/packages/shared/dist ./packages/shared/dist
COPY apps/api/package.json apps/api/prisma.config.ts apps/api/docker-entrypoint.sh ./apps/api/
COPY apps/api/prisma ./apps/api/prisma
WORKDIR /app/apps/api
USER node
EXPOSE 4000
# Applies pending database migrations, then starts the API (and its worker).
CMD ["sh", "./docker-entrypoint.sh"]
