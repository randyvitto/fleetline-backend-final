# payment-service image. Build from the repo root:
#   docker build -f apps/payment-service/Dockerfile -t fleetline-payment-service .

# ---- build: full dev dependencies, webpack bundle ----------------------------
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY libs ./libs
COPY apps ./apps
RUN npx nest build payment-service

# ---- runtime: production dependencies + bundle only ---------------------------
FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist/apps/payment-service ./dist/apps/payment-service
USER node
EXPOSE 4002 4003
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=5 \
  CMD wget -qO- http://127.0.0.1:4002/health > /dev/null || exit 1
# Migrations run on start.
CMD ["node", "dist/apps/payment-service/main"]
