# NestJS API. Build from the repository root:  docker build -f docker/api.Dockerfile -t cms-api .
FROM node:20-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/admin/package.json apps/admin/
RUN npm ci
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npm run build -w @cms/shared \
 && cd apps/api \
 && node scripts/postgres-schema.js \
 && npx prisma generate --schema prisma/postgres/schema.prisma \
 && npm run build

FROM node:20-bookworm-slim
ENV NODE_ENV=production PORT=4000
WORKDIR /app/apps/api
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/* \
 && mkdir -p /data/uploads && chown -R node:node /data
COPY --from=build --chown=node:node /app /app
USER node
ENV UPLOAD_DIR=/data/uploads
VOLUME /data/uploads
EXPOSE 4000
# apply database migrations, then start. The first super admin is created from SEED_SUPERADMIN_* when the database is empty.
CMD ["sh", "-c", "npx prisma migrate deploy --schema prisma/postgres/schema.prisma && node dist/main.js"]
