# AI-chat-first portfolio
Two interfaces, one site. **Chat** (`#/chat`) is the front door: visitors ask about your work and the AI answers from your data and shows cards. **Gallery** (`#/gallery`) is the browsable view of the same data. You add content by chatting and dropping files; there is no admin form.

## How it works
- D1 table `portfolio_items` (collection, title, body, tags, media, data JSON). A "collection" is just a label: photos, projects, baseball-quiz, writing, contact. New kinds of content need no migration.
- Cloudinary stores uploaded images and files. The database keeps only their URLs, and the gallery asks Cloudinary for resized, optimised versions.
- Worker `/api/chat`: an NVIDIA-hosted model (OpenAI-style API) with tools. Visitors get `list_items` only (read-only). With the owner key, it also gets `add_items`, `update_item`, `delete_item`. Photos are captioned by an optional vision model (`NVIDIA_VISION_MODEL`); CSV/JSON/text files are read and turned into one item per row.
- Tap **Owner** in the header and enter your key to unlock adding and the + file button.

## Deploy
GitHub Actions deploys on every push to `main` (see `.github/workflows/deploy.yml`): it finds your existing D1 database, adds the `portfolio_items` table, deploys the `lord-kaelen` Worker and pushes the secrets from GitHub. Images live in Cloudinary. Nothing is shared with the finance research desk. Full steps: `DEPLOY-GUIDE.md`.

## The assistant
- **Retrieval:** each question is matched against every record (title, tags, description, details) and the best few go to the model as numbered context, so answers cite your own data.
- **Short by default:** one to three sentences. It writes longer only when asked to present, explain in detail or write something up.
- **Interviews and leads:** when a visitor shows intent it asks one question at a time (need, name, email or WhatsApp, location), confirms, then saves a lead. Leads appear on the Dashboard with a status you can change. Optional: set `LEAD_WEBHOOK_URL` in `wrangler.jsonc` `vars` to also post each lead to Slack, Discord, Make or Zapier.

## The three tabs
- **Chat:** short answers with numbered markers and one "N sources" button. The "All sources" dropdown limits what it searches. Owners also get the Studio panel.
- **Sources:** every record, searchable. Owners can open any record and edit it by hand (title, description, tags, details as `key: value` lines, photos), add a new one, or delete.
- **Gallery:** photos only. Tap one for its record; project photos show the project's details.
- **Mini pages:** open any item's full page (`#/i/<id>`) for a clean explainer with "Ask about this" and "Next in <collection>" links. Services work well as mini pages.

## First content to try
"Add these photos to the gallery" (drop your 24 images from the old site), or upload a CSV of baseball quiz questions and say "turn this into my baseball quiz".

## Not built yet
Visitor rate limiting (add a Cloudflare rate-limit rule on `/api/chat`), per-collection custom layouts (a quiz you can play), streaming replies, contact form.
