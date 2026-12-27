# Nawla order service

The `nawla-chat` Railway service runs the order API, Arabic staff dashboard, shopping assistant and WhatsApp worker. Keep the production volume mounted at `/data` and preserve `CHAT_DIR`. The volume holds orders, tracking hashes, conversations, ratings and linked device data. Back it up privately before a schema change. Never copy device data between stores.

## Verification

Run the following from the repository root with Node 24 and Bun 1.4.5.

```sh
bun install --frozen-lockfile
bun install --cwd service --frozen-lockfile --ignore-scripts
bun run build
bun run test:service
bun run package:service
docker build --tag nawla-service:tested artifacts/service
bash .github/scripts/test-container.sh nawla-service:tested
```

The tests use disposable SQLite databases and mocked model calls. The container check uses an isolated network and a temporary filesystem. The Dockerfile expects the generated context from [the packager](../scripts/package-service.mjs). It excludes local configuration, tests, sessions, databases and installed dependencies. The release pipeline uses the same package and verifies its live digest. See [operations](../docs/operations.md#github-actions).

## Staff workflows

- Open [Nawla administration](https://nawla-chat-production.up.railway.app/admin) and sign in. The shared admin credential stays in page memory. Log out when finished.
- In **الطلبات**, filter or change an order’s state. The API checks the previous state to detect concurrent edits and calculates prices from the deployed catalog.
- In **المحادثات**, inspect ratings and filter for negative feedback or conversations already handled by staff. Choose **إيقاف المساعد** to take over. Sending a reply or correction also pauses the assistant for that conversation. The customer retains the original answer and sees the correction separately. **استئناف المساعد** resumes automated replies.
- The browser stores a random access key for the conversation and the latest order status. Clearing site data removes device access. An order’s tracking code can be copied from the empty cart after submission and used privately in chat. Keep it confidential.

Keep `ADMIN_PASSWORD`, `CHAT_DIR`, `CHAT_PROXY` and `OPENAI_API_KEY` in the service environment. Use `WA_ENABLED=0` to disable the worker. Never put a pairing QR, login credential or private customer record in a build artifact or log.

## Optional WhatsApp follow-up

To connect the store phone, authenticate at /admin, expand ربط واتساب المتجر and scan with WhatsApp Linked Devices. This enables automated replies to incoming direct text messages. Unlink the device in WhatsApp to revoke access.

The Rust worker skips history and ignores groups and self messages. The in-process MCP server binds the sender number before reading up to ten recent matching purchases. Local Syrian mobile numbers are normalized to +963. Order lines, totals, status and catalog data are provided to the model alongside the incoming message. Customer names, delivery details and notes are excluded from order context. The agent cannot create or change orders. Use checkout to place an order. The WhatsApp link on the receipt appears only while the worker reports a connected number.
