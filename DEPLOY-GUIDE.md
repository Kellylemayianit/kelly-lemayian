# Write and deploy guide (connect your existing `lord-kaelen` Worker to this repo)
No terminal, no GitHub Actions. Cloudflare builds and deploys straight from GitHub. About 30 minutes.

**What happens to the old site:** the first deploy from this repo replaces whatever the `lord-kaelen` Worker serves now. Its address and any custom domain stay the same. The old site had no database (its content lived inside its code), so there is nothing to export; you add that content again by chatting (Part 6).

## Part 1: Collect your keys (keep them in a private note)
1. **Cloudinary** (cloudinary.com → dashboard → Settings → API Keys): copy **Cloud name**, **API key**, **API secret**.
2. **NVIDIA** (build.nvidia.com): the API key you already have (starts `nvapi-`). The model is set in `wrangler.jsonc` under `NVIDIA_MODEL` (default `nvidia/nemotron-3-super-120b-a12b`).
3. **Your owner key:** invent a long passphrase (20+ characters). You type it after tapping **Owner** on the site. Use a different one from your finance project.

You do **not** need a Cloudflare API token or account ID this time.

## Part 2: Create the database (Cloudflare dashboard)
1. **Storage & Databases → D1 → Create database**. Name it `ai-portfolio-db`.
2. Open its **Console** tab, paste the whole contents of `migrations/0001_init.sql`, and run it. You should see the `items` table appear.
3. Copy the **Database ID** from the database's page.

## Part 3: Put the code in the repo
1. Use the GitHub repo the `lord-kaelen` Worker is already connected to, or a new one (you can connect it in Part 4).
2. Delete the old site's files (`src/`, `styles/`, `assets/`, `index.html`, old `README.md`), then upload everything from this zip: `src`, `public`, `migrations`, `wrangler.jsonc`, `README.md`, `DEPLOY-GUIDE.md`. Commit to `main`.
   - Keep your 24 old photos somewhere safe; you will upload them through the chat later.
3. Edit `wrangler.jsonc` on GitHub (pencil icon):
   - `"name"` must match the Worker's name in Cloudflare **exactly**. It is set to `lord-kaelen`; if yours is spelled differently, change it here.
   - Replace `PASTE_YOUR_D1_DATABASE_ID` with the ID from Part 2.
   - Set `OWNER_NAME` to the name you want the AI to use.

## Part 4: Connect the Worker to the repo
1. Cloudflare → **Workers & Pages → lord-kaelen → Settings → Builds → Connect** (authorize the GitHub app if asked).
2. Pick the repo and branch `main`. Leave **Build command** empty. **Deploy command:** `npx wrangler deploy`. Root directory: `/`.
3. Save. Commit any small change (or use **Retry build**) to trigger the first build. Watch it under the **Builds** tab until it succeeds.
   - If the repo was already connected, you can skip this: your commit in Part 3 already started a build.

## Part 5: Add the secrets
Worker → **Settings → Variables and Secrets → Add**. Type **Secret** for each of these five, names exactly as written:

`WRITE_KEY`, `NVIDIA_API_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`

Secrets set here survive every future deploy. Open your site address (shown at the top of the Worker page).

## Part 6: First use (write content by chatting)
1. Tap **Owner**, enter your `WRITE_KEY`. A **+** button appears by the message box.
2. Try, in order:
   - "What is in my portfolio now?" (should say it is empty)
   - **+**, pick 3–5 photos, send "Add these to the gallery under photos. Use these titles: …"
   - Open the **Gallery** tab to see them.
   - Upload a CSV of baseball quiz questions: "Turn this into my baseball quiz, one item per row. Put the answer in data."
   - "Add my contact: WhatsApp [link], email [address]."
3. Edit by asking: "Change the title of the rooftop photo", "Pin the baseball quiz first", "Delete the duplicate" (it asks first).
4. Share the link. Clients land on the chat; the **Gallery** tab shows everything. They cannot change anything.

Photos: the default model cannot see images, so it writes titles from the filename and what you tell it. To have photos described automatically, set `NVIDIA_VISION_MODEL` in `wrangler.jsonc` to a vision model from your NVIDIA catalog (experimental, untested here).

Tip: keep collection names consistent (`photos`, `projects`, `baseball-quiz`, `writing`, `contact`); each becomes a gallery filter. Files over 10 MB are rejected.

## Troubleshooting
| Problem | Fix |
|---|---|
| Build fails: name mismatch / "Worker name" error | `"name"` in `wrangler.jsonc` must equal the Worker's name in Cloudflare. |
| Build fails mentioning `database_id` | The placeholder was not replaced. Paste the real D1 ID from Part 2. |
| Site loads but gallery/chat errors with "no such table: items" | Part 2 step 2 was skipped. Run `0001_init.sql` in the D1 Console. |
| "NVIDIA_API_KEY is not set" / "NVIDIA rejected the API key" | Re-add `NVIDIA_API_KEY` in Part 5 (no spaces, starts `nvapi-`). |
| "NVIDIA is rate limiting this key" | The free tier allows about 40 requests a minute, and one chat can use several. Wait a minute. |
| The AI says it added things but the gallery is empty | Free models sometimes skip the tool call. Say "use add_items to save that now", or try another model in `NVIDIA_MODEL`. |
| "Cloudinary: Invalid Signature" / "Invalid api_key" | A Cloudinary secret was copied wrong. Re-add all three. |
| "Owner key needed" | Tap **Owner** and re-enter the exact `WRITE_KEY`. |
| Old variables disappeared after deploy | `wrangler deploy` replaces plain variables defined only in the dashboard. Put any you need in `wrangler.jsonc` under `vars` (secrets are untouched). |

## Later
- **Free-tier note:** NVIDIA's free build.nvidia.com endpoints are meant for prototyping and testing. Check their terms before relying on this for client traffic.
- **Database changes:** add a new file like `migrations/0002_name.sql` and run its SQL in the D1 Console. Never edit `0001`.
- **Spam protection:** Cloudflare → Security → WAF → Rate limiting rules: limit `/api/chat` to about 20 requests/minute per visitor.
- **Backups:** D1 Time Travel restores to any point in the last 30 days; photos stay in your Cloudinary account.
- **Never share** the Cloudinary secret, `WRITE_KEY` or NVIDIA key.
