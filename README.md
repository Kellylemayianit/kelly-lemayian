# Research desk (chat-first)
An AI chat for your market research, on Cloudflare. A Worker serves the site and the API, a D1 database keeps your chats, theses, check-ins and CFTC positioning, and a language model answers using your own data through tools. Everything deploys from GitHub Actions. No local terminal.

## Secrets to add in GitHub (Settings, Secrets and variables, Actions)
- `CLOUDFLARE_API_TOKEN`: "Edit Cloudflare Workers" template plus Account, D1, Edit
- `CLOUDFLARE_ACCOUNT_ID`
- `WRITE_KEY`: your owner key, a long passphrase you invent (20+ characters, not a word you use elsewhere). The site asks for it on first visit. Clients never use it: each gets a personal link (see Clients).
- `NVIDIA_API_KEY`: the `nvapi-...` key from build.nvidia.com. The chat uses NVIDIA's hosted models only.

The model is `NVIDIA_MODEL` in `wrangler.jsonc`. Its name shows next to the send button, and Data status checks the key and that the model exists in your NVIDIA catalog.

NVIDIA note: the free build.nvidia.com endpoints are for prototyping and testing, with a rate limit of roughly 40 requests a minute per key (each tool lookup in an answer counts as a request). Using them in production needs an NVIDIA AI Enterprise licence, so check their terms before relying on this for anything beyond your own research.

Upload the project files to the repo root, commit to `main`, and watch the Actions tab. The pipeline runs a syntax check and the backend tests, applies the D1 migrations, deploys, sets the secrets, smoke tests, then runs a first CFTC sync.

## How the chat works
- You type a question. The Worker sends it to the model with a set of tools: prices (EUR/USD, calculated DXY, BTC, ETH, SOL), CFTC positioning, your thesis and check-ins, DefiLlama chains and protocols, and two display tools.
- Numbers come from tools, never from the model's memory. Charts and tables open in the side panel only when you ask to see something.
- FX | Crypto in the header sets the context. FX: the dollar, the euro, EUR/USD, and BTC, ETH, SOL as USD pairs, plus CFTC positioning. Crypto: chains, protocols, stablecoins, yields.
- Tools menu (the + in the composer): compare, add a check-in, write a thesis, type in EXY positions.
- Account menu: theme (Harbor, Ledger, Dusk, match device, or load your own JSON file), Data status, lock this browser.
- Data status checks every source and the AI key. Use it first when something looks off.

## Limits
Answers are capped at 1,600 tokens and 6 tool rounds. Reasoning models that print their thinking are filtered so only the answer reaches the screen. Model quality varies: test any new model with a few questions where you know the answer, and watch for invented numbers.

## Data
- Crypto prices: DefiLlama coins API. EUR/USD and the dollar index: ECB reference rates via Frankfurter, once per working day, not live. The dollar index is calculated from the public formula and can differ slightly from the ICE value.
- Positioning: CFTC Traders in Financial Futures, leveraged funds, net = long minus short. Markets: US dollar index (098662), Euro FX (099741). EXY is typed in by you.
- Crypto data: DefiLlama chains, protocols, stablecoins, yields.

## Layout
- `public/` the site (vanilla JS modules, no build step)
- `src/` the Worker: `routes/` API, `llm/` NVIDIA streaming and tools, `data/` prices
- `migrations/` D1 schema. Add `000N_name.sql` for changes. Never edit an applied file
- `test/run.mjs` backend tests: `node --experimental-sqlite test/run.mjs`

To lock the whole site, put Cloudflare Access in front of the Worker.

## Clients
You are the owner. Your clients read; only you write.
- **Add a client**: Account menu, Clients and access, type a name. You get an invite link like `https://your-site/#k=rk_...`. Send it privately. **It works once**: the client chooses their email and a password (10+ characters), types the code from the picture on the page, and is signed in. After that they sign in with email, password and a fresh code. The link is shown once and only its hash is stored; after set-up it is deleted from the database.
- **The on-page code**: a picture of 6 digits, replaced every 45 seconds, made and checked by the Worker itself (signed with `CODE_SECRET`, or `WRITE_KEY` if you set no separate one). Nothing is stored and no outside service is called. Be clear about what it is: a speed bump that keeps simple scripts out, not a second factor. Anyone who can read the picture can use it inside its 45 seconds. The real protection is the password, the lock (5 wrong tries lock the account for 10 minutes), and sessions that you can end. It cannot be read by a screen reader, so for a client who needs that, reset their sign-in and tell them; a different check would be needed.
- **Forgot a password**: Reset sign-in gives a new link, clears the old password and ends all their sessions. (Email is not used anywhere, because the free plan cannot send it.)
- **Password cost**: passwords are hashed with PBKDF2-SHA256, 30,000 rounds by default, which takes about 5 ms of CPU so a sign-in fits the free plan's 10 ms limit. On a paid plan set `PBKDF2_ITERATIONS` to `100000` (the most Workers allows). Hashes remember their own round count, so changing it later breaks nobody. If the Worker logs "exceeded CPU" on sign-in, lower the number.
- **What a client sees**: your thesis and check-ins, the reports sent to them (FX in blue, crypto in Dusk, with a dot for unread), the short version at the top of each report, and a form to ask for a chain or protocol, with a 3-step tracker (Waiting, In progress, Report ready). Limits: 10 waiting requests and 10 new ones per day.
- **Ask about this report**: under each report a client can ask up to **5 questions a day**. The model sees that report's text and may look up live DefiLlama and market data (read-only tools; no charts, no other reports, no other clients' data). It will not give buy or sell advice. The count resets at midnight Nairobi time (`ASK_DAY_OFFSET_HOURS`, default 3). A failed answer does not use a question. Because the free NVIDIA key is shared, no more than 20 answers may start per minute across everyone (`ASK_PER_MINUTE`); a client who hits it is told to retry and is not charged.
- **Market tag**: when you send a report, choose FX or Crypto and optionally write "the short version". The colours follow: FX is Harbor (blue), crypto is Dusk. The owner side follows the FX/Crypto switch the same way. Choosing a theme by hand in the account menu turns "Follow the market" off.
- **Your side**: the sidebar shows a "client requests" box when someone asks. Analyse opens a chat with the question filled in. Under any answer, "Send as report" lets you edit it and pick Everyone or chosen clients (charts and tables can be attached). Account menu, Sent reports shows how many opened each one.
- The owner chat is still owner-only. Clients only ever cost model traffic through the 5-a-day report questions.

## Models (free NVIDIA catalog)
`NVIDIA_MODEL` is the text model. `NVIDIA_MODEL_VISION` and `NVIDIA_MODEL_FAST` are reserved for reading chart images and for classification jobs; until you set them they fall back to the text model. Nothing uses them yet.

## Reliability
The model call retries rate limits and server errors with backoff, gives up after 45 s of no answer or 90 s of silence mid-answer, sends a heartbeat so reasoning pauses do not drop the connection, and stops when you press Stop or leave the page (what was already written is saved). Display-only tools (follow-ups, charts, tables) no longer cost an extra model round.

## Try it without deploying
`node --experimental-sqlite test/dev.mjs` then open http://localhost:8787 . The owner key is `owner-secret-key`; Ann can sign in with ann@example.com / ann-demo-password (open http://localhost:8787/__lastcode to read the current code while testing; that route exists only in this script) and Bob has an invite link, printed in the terminal. It uses a pretend market and a pretend AI, so no keys are needed.

## Not built yet
A shared model queue (a Durable Object) if you ever outgrow the per-minute ceiling; a staging copy of the Worker; Telegram auto-publishing; live prices. Backups: D1 Time Travel keeps 7 days on the free plan.
