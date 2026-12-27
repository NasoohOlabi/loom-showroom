FROM rust:1.95-bookworm AS worker
WORKDIR /build
COPY worker/ ./
RUN cargo build --locked -j 2 && strip target/debug/nawla-whatsapp

FROM oven/bun:1.4.5 AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile --ignore-scripts

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=worker /build/target/debug/nawla-whatsapp /usr/local/bin/
COPY --from=deps /app/node_modules ./node_modules
COPY *.mjs admin.html ./
COPY .cache/manifest.json .cache/manifest.json
ENV WA_ENABLED=1
CMD ["node","chat-server.mjs"]
