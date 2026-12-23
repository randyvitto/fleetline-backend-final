# main-api image. Build from the repo root:
#   docker build -f apps/main-api/Dockerfile -t fleetline-main-api .

# ---- build: full dev dependencies, webpack bundle ----------------------------
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY libs ./libs
COPY apps ./apps
RUN npx nest build main-api

# ---- runtime: production dependencies + bundle only ---------------------------
FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist/apps/main-api ./dist/apps/main-api
# Local image storage fallback (STORAGE_PROVIDER=local); mount a volume here.
RUN mkdir -p uploads && chown node:node uploads
USER node
EXPOSE 4000 4001
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=5 \
  CMD wget -qO- http://127.0.0.1:4000/health > /dev/null || exit 1
# Migrations run on start. Seed with: node dist/apps/main-api/main seed
CMD ["node", "dist/apps/main-api/main"]
