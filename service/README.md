# Nawla order service

The production service is nawla-chat in the nawla project. Keep its persistent CHAT_DIR volume attached. It holds orders, tracking hashes and the WhatsApp device database. Never copy device data between stores.

Build the storefront from the repository root with bun run build. Run node --test service/agent.test.mjs and cargo check --locked --manifest-path service/worker/Cargo.toml. The test uses an in-memory order database and a mocked model response.

For a service release, use service/ as the Docker build context. First generate service/.cache/manifest.json from the same storefront build with this command from the repo root.

```sh
node -e "const fs=require('node:fs'); fs.mkdirSync('service/.cache',{recursive:true}); fs.writeFileSync('service/.cache/manifest.json',JSON.stringify({store:require('./.cache/manifest.json').store}))"
```

Include that ignored manifest in the upload. Exclude node_modules, worker/target, device files and secrets. Keep the existing ADMIN_PASSWORD, CHAT_DIR, CHAT_HOST, CHAT_PROXY and OPENAI_API_KEY settings. WA_ENABLED=0 disables the worker.

To connect the store phone, authenticate at /admin, expand ربط واتساب المتجر and scan with WhatsApp Linked Devices. This enables automated replies to incoming direct text messages. Unlink the device in WhatsApp to revoke access.

The Rust worker skips history and ignores groups and self messages. The in-process MCP server binds the sender number before reading up to ten recent matching purchases. Local Syrian mobile numbers are normalized to +963. Order lines, totals, status and catalog data are provided to the model alongside the incoming message. Customer names, delivery details and notes are excluded from order context. The agent cannot create or change orders. Use checkout to place an order. The WhatsApp link on the receipt appears only while the worker reports a connected number.
