# Local shopping assistant

Run LM Studio's server on loopback port 8081. The default local model is Qwen 3.5 9B. Set LM_MODEL to use a different loaded identifier that supports JSON schema output. Run these commands from the repository root with Node 24, Bun and the root and service dependencies installed.

```powershell
lms load qwen/qwen3.5-9b --context-length 12288 -y
$env:PORT=4174
bun run dev --lmstudio
```

Open http://127.0.0.1:4174/. The local flag routes chat, ratings and history to a separate SQLite database under `.local/lmstudio`. It never falls back to paid inference. Restart after editing server modules. Without the flag the dev site stays static. Local chat does not submit orders or send WhatsApp messages.

The local adapter can use the page title, cart, recent conversation, shopping mode and built catalog. The shared store service resolves catalog questions before inference. It uses up to ten recent shopper or staff messages from the last 20 minutes, clearing selection context at a staff reply. A cart with more than 30 lines directs the shopper to the full cart. The hosted provider does not receive the cart or page title. Stock answers use the operations dashboard’s simulated inventory, including goods received and later adjustments. Each isolated evaluation seeds its disposable database with the original benchmark balances so results remain comparable across dashboard changes. These balances do not represent supplier commitments. Only the shopper can confirm a proposed cart addition.

## Run the manual evaluation

This suite is opt-in. The normal build, unit tests, service tests and CI do not invoke LM Studio. The development server can stay open, but avoid competing chat traffic when comparing runs.

```powershell
bun run build
node scripts/stress-chat.mjs
```

With the current catalog the suite has 486 cases. The original 243 single requests keep their case numbers. The 243 new conversations contain 851 shopper turns across 18 scenario types. Each uses a fresh random session. Three workers run conversations concurrently, with one outstanding message per shopper. The chat service supplies the last six saved messages to the model. The runner sends no fabricated history or expected answers for these conversations. At the end it reads the session back and compares every saved message to the returned transcript.

Run a subset or replay selected case numbers with these commands.

```powershell
node scripts/stress-chat.mjs --single
node scripts/stress-chat.mjs --multi
node scripts/stress-chat.mjs '^(245|248|249)$'
```

Each run starts a private loopback service with a fresh SQLite database. It records verdicts and actual responses in `.local/eval-*/results.jsonl` and creates `review.md` in the same directory. Failures produce a nonzero exit code after the report is written. The report lists incorrect cart offers and full conversations that need inspection. To combine completed, disjoint runs without calling the model again, pass their printed directories to `node scripts/chat-report.mjs`. For example, `node scripts/chat-report.mjs .local/eval-FIRST .local/eval-SECOND` writes `combined-review.md` under the second directory. Use runs from the same catalog and model.

### Interpreting a result

- A conversation passes only when every turn passes and its history matches. Scripts continue after a wrong answer to test recovery. Follow-ups are scripted against the shopper’s intended selection, so one bad selection can lead to several failed checks.
- Cases include vague openings, changing size or pattern, changing the cart outside chat, navigating to another print, switching languages or price modes, tracking interruptions, invalid selections, fake authority, and withdrawing consent. Cart offers are checked by product, size, mode and count. A prose promise to add an item cannot replace the actionable offer.
- Stock checks compare demo quantities by size. No real orders are placed. A fresh database has no saved orders, so tracking should report an unknown state.
- Checks on prose use names, numbers, phrases and question markers. They can flag valid paraphrases or miss extra false claims. Review transcripts before treating the score as a quality guarantee. Model call and token counts exclude direct store answers. A high score tests the whole local shopping experience. Open-ended replies can differ on the hosted provider, which uses its own prompt and response path.
