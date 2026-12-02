# Write and deploy guide
No terminal needed. Everything is done in a browser, in about 30–40 minutes the first time.

## What you are setting up
| Piece | What it does | Cost |
|---|---|---|
| GitHub | holds the code, runs the deploy | free |
| Cloudflare Workers + D1 | runs the site, API and database | free tier is plenty to start |
| Cloudinary | stores and resizes your photos/files | free tier |
| Anthropic API | the AI behind the chat | pay as you use; add a small credit |

## Part 1: Collect your keys (keep them in one private note)
1. **Cloudinary.** Sign up at cloudinary.com. On the dashboard, open **Settings → API Keys** (or the "Product Environment Credentials" box). Copy three things: **Cloud name**, **API key**, **API secret**.
2. **Anthropic.** At console.anthropic.com create an account, add a little credit under Billing, then **API Keys → Create key**. Copy it (starts with `sk-ant-`).
3. **Cloudflare account ID.** Sign up at cloudflare.com. Open **Workers & Pages**; your **Account ID** is shown on the right side of that page. Copy it.
4. **Cloudflare API token.** Go to **My Profile → API Tokens → Create Token**. Use the **Edit Cloudflare Workers** template. Before saving, click **Add more** and add a permission: **Account → D1 → Edit**. Create the token and copy it now (it is shown once).
5. **Your owner key (`WRITE_KEY`).** Invent a long passphrase, 20+ characters. This is what you type after tapping **Owner** on the site. It must be different from your finance project's key.

## Part 2: Put the code on GitHub
1. On github.com, create a **new private repository** named `ai-portfolio` (empty, no README).
2. Unzip `ai-portfolio.zip` on your phone or PC. In the repo, choose **Add file → Upload files** and drag in **everything inside the folder**, including the hidden `.github` folder (if your phone hides it, upload from a PC, or create the file `.github/workflows/deploy.yml` by hand with **Add file → Create new file** and paste the contents). Commit to `main`.
   - Check that the repo root shows `src`, `public`, `migrations`, `wrangler.jsonc`, and `.github/workflows/deploy.yml`.
3. Edit `wrangler.jsonc` in GitHub (pencil icon) and change `OWNER_NAME` to the name you want the AI to use.

## Part 3: Add the secrets
In the repo: **Settings → Secrets and variables → Actions → New repository secret**. Add these seven, names exactly as written:

`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `WRITE_KEY`, `ANTHROPIC_API_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`

## Part 4: Deploy
1. Open the **Actions** tab. A run named "Deploy portfolio" starts on every commit. If none started, open it and click **Run workflow**.
2. Wait for the green tick (2–3 minutes). Steps are: syntax check, deploy, apply database migrations, set secrets, smoke test.
3. Your site address is in the **Deploy** step log (look for a line ending in `workers.dev`), or in Cloudflare under **Workers & Pages → ai-portfolio**.

## Part 5: First use (write content by chatting)
1. Open the site and tap **Owner**, then enter your `WRITE_KEY`. The header shows **Owner ✓** and a **+** button appears by the message box.
2. Try these, in order:
   - "What is in my portfolio now?" (should say it is empty)
   - Tap **+**, pick 3–5 photos, send "Add these to the gallery under photos. Write titles and tags from what you see."
   - Open the **Gallery** tab. Your photos should be there.
   - Upload a CSV of baseball quiz questions and send "Turn this into my baseball quiz, one item per row. Put the answer in data."
   - Send "Add my contact: WhatsApp [link], email [address]" to create a contact item.
3. Fix things the same way: "Change the title of the rooftop photo to …", "Pin the baseball quiz first", "Delete the duplicate photo" (it will ask before deleting).
4. Share the link with a client. They land on the chat; the **Gallery** tab shows everything. They cannot change anything.

Tips: use a collection name consistently (`photos`, `projects`, `baseball-quiz`, `writing`, `contact`) because each one becomes a filter in the gallery. Files over 10 MB are rejected; resize big photos first.

## Troubleshooting
| Problem | Fix |
|---|---|
| Deploy fails at the **Deploy** step mentioning D1 or a database id | Cloudflare dashboard → **Storage & Databases → D1 → Create database**, name it `ai-portfolio-db`. Copy its ID. In `wrangler.jsonc` change the D1 line to include `"database_id": "PASTE-ID"` and commit. |
| Deploy fails at a **secret put** step | One secret is missing or misnamed in GitHub. Check all seven. |
| Chat says "ANTHROPIC_API_KEY is not set" or the AI request failed | Re-save the secret and re-run the workflow. Check your Anthropic credit balance. |
| Upload says "Cloudinary: Invalid Signature" or "Invalid api_key" | The Cloudinary key or secret was copied wrong. Re-save the secrets and re-run. |
| Upload says "Owner key needed" | Tap **Owner** and re-enter the key, exactly as saved in `WRITE_KEY`. |
| Photos added but gallery shows no image | The item has no Cloudinary URL. Upload the photo again with **+**, then ask the chat to attach it to that item. |
| Changed a secret | Secrets are pushed on every deploy: edit the GitHub secret, then **Actions → Run workflow**. |

## Later
- **Custom domain:** Cloudflare → Workers & Pages → ai-portfolio → **Settings → Domains & Routes → Add**.
- **Protect the chat from abuse:** Cloudflare → **Security → WAF → Rate limiting rules**, limit `/api/chat` to about 20 requests per minute per visitor.
- **Backups:** D1 has Time Travel (restore to any point in the last 30 days). Photos stay in your Cloudinary account.
- **Never share** your Cloudinary API secret, `WRITE_KEY` or Anthropic key. They live only in GitHub secrets and the Worker.
