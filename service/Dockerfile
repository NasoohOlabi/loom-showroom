FROM rust:1.95-bookworm@sha256:6258907abe69656e41cd992e0b705cdcfabcbbe3db374f92ed2d47121282d4a1 AS worker
WORKDIR /build
COPY worker/ ./
RUN cargo build --locked -j 2 && strip target/debug/nawla-whatsapp

FROM oven/bun:1.4.5@sha256:3aa040e5445efa09d75bb428a64ba50db13e2b3ac9b6b0c7f145615f62b2ee18 AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile --ignore-scripts

FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202
WORKDIR /app
COPY --from=worker /build/target/debug/nawla-whatsapp /usr/local/bin/
COPY --from=deps /app/node_modules ./node_modules
COPY *.mjs admin.html admin.js dashboard.js desk.js wa.js admin.css release.txt ./
COPY admin-media.css .cache/admin-media.css
COPY catalog.json .cache/manifest.json
ENV WA_ENABLED=1
CMD ["node","chat-server.mjs"]
