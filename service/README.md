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
- The default overview and the **الطلبات**, **المخزون**, **العملاء**, **المشتريات** and **الحركات** tabs use shared demo data. The first staff visit creates the sample in a separate SQLite record. It persists across logins. Use **الإعدادات** to restore the sample from the current catalog for all staff or choose a phone layout. On mobile, find settings under **المزيد**.
- Create an order to deduct stock, mark it paid to record a simulated collection, or cancel it to put items back and exclude that payment. Reopening checks availability again. Customer histories group orders by name and city. Demo actions never send messages, process real payments, change the public catalog or affect checkout.
- In **المخزون**, **حركة مخزون** records a receipt, issue or physical count. Use **شراء** to order from a supplier. Confirm receipt under **المشتريات** to increase stock once. The movement log shows the resulting balance for each size. If another staff member saves first, close the form and refresh before retrying.
- In **طلبات الموقع**, filter or change a storefront order’s state. The API checks the previous state to detect concurrent edits and calculates prices from the deployed catalog.
- In **محادثات الموقع**, inspect ratings and filter for negative feedback or conversations already handled by staff. Choose **إيقاف المساعد** to take over. Sending a reply or correction also pauses the assistant for that conversation. The customer retains the original answer and sees the correction separately. **استئناف المساعد** resumes automated replies.
- The browser stores a random access key for the conversation and the latest order status. Clearing site data removes device access. An order’s tracking code can be copied from the empty cart after submission and used privately in chat. Keep it confidential.

Keep `ADMIN_PASSWORD`, `CHAT_DIR`, `CHAT_PROXY` and `OPENAI_API_KEY` in the service environment. Use `WA_ENABLED=0` to disable the worker. Never put a pairing QR, login credential or private customer record in a build artifact or log.

Shopping chat has no daily message quota. In a rolling minute, a browser session can send up to 30 messages and repeat the same normalized model prompt of at least 12 characters four times. Legacy pages without a session use the source IP. The model also has a backstop of 75 calls per source IP per minute and 12 concurrent calls per service process. Catalog answers, tracking and staff replies bypass the model limits. Checkout has separate request limits. These short-lived counters reset on service restart.

## Optional WhatsApp follow-up

Open **واتساب** in the sidebar or under **المزيد** on mobile. **تجربة المحادثات** opens five local practice conversations. They reset at logout and never contact WhatsApp.

For live use, scan the pairing QR with Linked Devices on the store phone. Under **إعدادات الربط**, check the connected number and pause or resume automatic replies across this account. Unlink the device in WhatsApp to revoke access.

Select a conversation to see its latest 100 messages. Use **تسلّم المحادثة** to take over before replying. Sending a staff message also pauses automation for that customer. **استئناف المساعد** enables replies to future messages when account automation is on. A takeover discards an unfinished model response. It cannot recall a message already handed to the worker. If sending is unconfirmed, check the phone before retrying.

The private SQLite volume retains account and customer numbers, chat addresses, handoff state and incoming text plus confirmed outgoing messages from this service. The inbox shows contacts for the connected store number only. Direct replies from another device and older phone history are not imported. The demo reset leaves these records untouched.

The Rust worker skips history and ignores groups and self messages. The in-process MCP server binds the sender number before reading up to ten recent matching purchases. Local Syrian mobile numbers are normalized to +963. Order lines, totals, status and catalog data are provided to the model alongside the incoming message. Customer names, delivery details and notes are excluded from order context. The agent cannot create or change orders. Use checkout to place an order. The WhatsApp link on the receipt appears only while the worker reports a connected number.

## Admin assistant

Open المساعد after signing into /admin. The desk uses the existing admin password and revision-checked inventory API. Only a confirmed preview saves a stock movement. A shop sale here records inventory only. To record a customer order instead, choose إنشاء طلب للصنف and confirm the order once. Doing both deducts twice.

The shopping assistant reads this resettable demo inventory. Website checkout records orders separately and does not reserve units. Shortage analysis compares received and preparing website lines against current demo balances. Reports use rolling 24-hour periods, Damascus day boundaries and separate ledgers. Cancelled orders appear in counts but contribute no value.

The optional Responses planner uses OPENAI_API_KEY and the ADMIN_MODEL override. Each request sends the current and previous prompt with storage disabled. Keep customer details in the forms. The server sends no order or inventory records to this planner. Without a provider, use the tool buttons or commands such as `بعت ٢ F-01/150`, `count 0 F-01/150` and `طلبات الموقع آخر يومين حسب المدينة`. The workspace history lasts until reset or page reload.
