# AI-chat-first portfolio
Two interfaces, one site. **Chat** (`#/chat`) is the front door: visitors ask about your work and the AI answers from your data and shows cards. **Gallery** (`#/gallery`) is the browsable view of the same data. You add content by chatting and dropping files; there is no admin form.

## How it works
- D1 table `items` (collection, title, body, tags, media, data JSON). A "collection" is just a label: photos, projects, baseball-quiz, writing, contact. New kinds of content need no migration.
- Cloudinary stores uploaded images and files. The database keeps only their URLs, and the gallery asks Cloudinary for resized, optimised versions.
- Worker `/api/chat`: Claude with tools. Visitors get `list_items` only (read-only). With the owner key, it also gets `add_items`, `update_item`, `delete_item`. Images are looked at by the AI to write titles and tags; CSV/JSON/text files are read and turned into one item per row.
- Tap **Owner** in the header and enter your key to unlock adding and the + file button.

## Deploy (GitHub Actions)
This is its own project: its own repo, Worker (`ai-portfolio`), D1 database (`ai-portfolio-db`), Cloudinary folder (`portfolio`) and secrets. Nothing is shared with the finance research desk. Use a different `WRITE_KEY` from the finance one.
Secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `WRITE_KEY`, `ANTHROPIC_API_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`. Full step-by-step: `DEPLOY-GUIDE.md`.
Commit to `main`. The first deploy creates the D1 database automatically. If that step errors, see Troubleshooting in `DEPLOY-GUIDE.md`.
Set your name in `wrangler.jsonc` → `OWNER_NAME`. Model: `ANTHROPIC_MODEL`.

## First content to try
"Add these photos to the gallery" (drop your 24 images from the old site), or upload a CSV of baseball quiz questions and say "turn this into my baseball quiz".

## Not built yet
Visitor rate limiting (add a Cloudflare rate-limit rule on `/api/chat`), per-collection custom layouts (a quiz you can play), streaming replies, contact form.
