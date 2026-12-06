# Next.js website + admin dashboard. Build from the repository root:
#   docker build -f docker/web.Dockerfile -t cms-web --build-arg NEXT_PUBLIC_API_URL=https://api.example.com/api/v1 --build-arg NEXT_PUBLIC_ADMIN_PATH=my-secret-path .
# NEXT_PUBLIC_* values are baked into the browser code at build time.
FROM node:20-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/admin/package.json apps/admin/
RUN npm ci
COPY packages/shared packages/shared
COPY apps/admin apps/admin
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_ADMIN_PATH=cms-admin
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL NEXT_PUBLIC_ADMIN_PATH=$NEXT_PUBLIC_ADMIN_PATH
RUN npm run build -w @cms/shared && npm run build -w @cms/admin

FROM node:20-bookworm-slim
ENV NODE_ENV=production PORT=3000
WORKDIR /app/apps/admin
COPY --from=build --chown=node:node /app /app
USER node
EXPOSE 3000
# API_URL is read at runtime: the address the web server uses to reach the API (can be an internal name like http://api:4000/api/v1)
CMD ["npx", "next", "start", "-p", "3000"]
