# AI-chat-first portfolio
Two interfaces, one site. **Chat** (`#/chat`) is the front door: visitors ask about your work and the AI answers from your data and shows cards. **Gallery** (`#/gallery`) is the browsable view of the same data. You add content by chatting and dropping files; there is no admin form.

## How it works
- D1 table `items` (collection, title, body, tags, media, data JSON). A "collection" is just a label: photos, projects, baseball-quiz, writing, contact. New kinds of content need no migration.
- Cloudinary stores uploaded images and files. The database keeps only their URLs, and the gallery asks Cloudinary for resized, optimised versions.
- Worker `/api/chat`: an NVIDIA-hosted model (OpenAI-style API) with tools. Visitors get `list_items` only (read-only). With the owner key, it also gets `add_items`, `update_item`, `delete_item`. Photos are captioned by an optional vision model (`NVIDIA_VISION_MODEL`); CSV/JSON/text files are read and turned into one item per row.
- Tap **Owner** in the header and enter your key to unlock adding and the + file button.

## Deploy
Deployed by Cloudflare itself: the existing `lord-kaelen` Worker is connected to this repo (Worker → Settings → Builds), so every commit to `main` redeploys. No GitHub Actions. The database is `ai-portfolio-db` (D1), images live in Cloudinary, and secrets live in the Worker's settings. Nothing is shared with the finance research desk. Full steps: `DEPLOY-GUIDE.md`.

## First content to try
"Add these photos to the gallery" (drop your 24 images from the old site), or upload a CSV of baseball quiz questions and say "turn this into my baseball quiz".

## Not built yet
Visitor rate limiting (add a Cloudflare rate-limit rule on `/api/chat`), per-collection custom layouts (a quiz you can play), streaming replies, contact form.
