# AI-chat-first portfolio
Two interfaces, one site. **Chat** (`#/chat`) is the front door: visitors ask about your work and the AI answers from your data and shows cards. **Gallery** (`#/gallery`) is the browsable view of the same data. You add content by chatting and dropping files; there is no admin form.

## How it works
- D1 table `items` (collection, title, body, tags, media, data JSON). A "collection" is just a label: photos, projects, baseball-quiz, writing, contact. New kinds of content need no migration.
- R2 bucket keeps uploaded files, served from `/media/<key>`.
- Worker `/api/chat`: Claude with tools. Visitors get `list_items` only (read-only). With the owner key, it also gets `add_items`, `update_item`, `delete_item`. Images are looked at by the AI to write titles and tags; CSV/JSON/text files are read and turned into one item per row.
- Tap **Owner** in the header and enter your key to unlock adding and the + file button.

## Deploy (GitHub Actions, same style as the research desk)
Secrets: `CLOUDFLARE_API_TOKEN` (Edit Cloudflare Workers + D1 Edit + R2 Edit), `CLOUDFLARE_ACCOUNT_ID`, `WRITE_KEY` (a long passphrase you invent), `ANTHROPIC_API_KEY`.
Commit to `main`. The first deploy creates the D1 database and R2 bucket automatically (needs Wrangler 4, set in the workflow). If that step errors, create `ai-portfolio-db` (D1) and `ai-portfolio-media` (R2) in the Cloudflare dashboard, add the D1 `database_id` to `wrangler.jsonc`, and re-run.
Set your name in `wrangler.jsonc` → `OWNER_NAME`. Model: `ANTHROPIC_MODEL`.

## First content to try
"Add these photos to the gallery" (drop your 24 images from the old site), or upload a CSV of baseball quiz questions and say "turn this into my baseball quiz".

## Not built yet
Visitor rate limiting (add a Cloudflare rate-limit rule on `/api/chat`), per-collection custom layouts (a quiz you can play), streaming replies, contact form.
