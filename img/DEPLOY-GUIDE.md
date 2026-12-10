# Deploy guide: push to GitHub, everything else is automatic
On every push to `main`, GitHub Actions: finds your existing D1 database, adds the portfolio table to it, deploys the `lord-kaelen` Worker, and sends your secrets to it. You never paste an ID or run a command.

## One-time setup (about 10 minutes)

### 1. GitHub secrets
Repo → **Settings → Secrets and variables → Actions → Secrets**. You need all seven, names exactly as written:

| Secret | Where it comes from |
|---|---|
| `WRITE_KEY` | a long passphrase you invent (this is your owner key on the site) |
| `NVIDIA_API_KEY` | your `nvapi-...` key |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Cloudinary dashboard → Settings → API Keys |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare → Workers & Pages, shown on the right |
| `CLOUDFLARE_API_TOKEN` | Cloudflare → My Profile → API Tokens → Create Token → template **Edit Cloudflare Workers**, then **Add more → Account → D1 → Edit**. Copy it when shown. |

The last two are what lets GitHub deploy for you. Without them the workflow stops at the first Cloudflare step.

### 2. Turn off Cloudflare's own Git build
Cloudflare → **Workers & Pages → lord-kaelen → Settings → Builds → Disconnect**. Cloudflare's Git connection cannot read GitHub secrets, and if it stays on it tries to deploy the same code a second time and fails. GitHub Actions replaces it.

### 3. Push the code
Upload everything in this zip to the repo (including the hidden `.github` folder; if your phone hides it, create `.github/workflows/deploy.yml` with **Add file → Create new file** and paste its contents). Commit to `main`.

Open the **Actions** tab. A green tick means it is live. The site address is in the **Deploy** step, or on the Worker's page in Cloudflare.

## Which database does it use?
Your existing one. The workflow looks at the D1 databases in your Cloudflare account and picks, in order: the one named in an optional repo variable `D1_DATABASE_NAME`; otherwise the only one with "kaelen" in its name; otherwise the only database you have. If you have none it creates `lord-kaelen`. If it cannot decide, it stops and prints the names it found. Then add the variable (**Settings → Secrets and variables → Actions → Variables → New repository variable**, name `D1_DATABASE_NAME`, value the exact database name) and click **Run workflow**.

It only adds one new table, `portfolio_items`. It never changes or deletes your other tables.

## Using it
1. Open the site, tap **Owner**, enter your `WRITE_KEY`. A **+** button appears.
2. Try: "What is in my portfolio now?", then **+** with a few photos and "Add these to the gallery under photos", then upload a CSV: "Turn this into my baseball quiz, one item per row. Put the answer in data."
3. Open the **Gallery** tab. Share the link with clients; they can read and chat but not change anything.

Photos: the default model cannot see images, so it titles them from the filename and what you tell it. To have photos described automatically, set `NVIDIA_VISION_MODEL` in `wrangler.jsonc` to a vision model from your NVIDIA catalog (untested).

## Bringing over your old site content
Open the site, tap **Owner**, then tap **Bring over my old site content** in the chat. It reads what the old Lord Kaelen site stored in that same browser (including anything you edited in its admin), or, if there is none, the original site content shipped in `public/old-site-seed.json`. It adds about 18 items (about, contact links, press and writing, services, projects, the tech hub) and skips anything already there, so it is safe to tap twice. Placeholder text and unconfirmed job-history entries are left out. Photos are not copied (they were files in the old code): upload them with **+**.

## Changing settings later
- Non-secret settings (`OWNER_NAME`, `NVIDIA_MODEL`) live in `wrangler.jsonc`; edit and commit.
- To change a secret, edit it in GitHub and click **Actions → Deploy portfolio → Run workflow**.

## Troubleshooting
| Problem | Fix |
|---|---|
| Fails at "Find your existing D1 database" with a list of names | Add the `D1_DATABASE_NAME` variable (above) and re-run. |
| Fails with an authentication or permission error on a Cloudflare step | The API token is missing **D1 → Edit**, or `CLOUDFLARE_ACCOUNT_ID` is wrong. Recreate the token and update the secret. |
| Fails at "Deploy" about a secret | One of the seven GitHub secrets is missing or misnamed. |
| Chat says "NVIDIA rejected the API key" | Re-save `NVIDIA_API_KEY` (no spaces, starts `nvapi-`) and re-run. |
| "No longer available" / answered 404 or 410 | NVIDIA retired the model. The Worker already tries two backups on its own. To pick one yourself, change `NVIDIA_MODEL` in `wrangler.jsonc` to a current free model from build.nvidia.com and commit. |
| "NVIDIA is rate limiting this key" | Free tier is about 40 requests a minute. Wait a minute. |
| Upload says "Cloudinary: Invalid Signature" | A Cloudinary secret was copied wrong. Re-save all three and re-run. |
| The AI says it added things but the gallery is empty | Free models sometimes skip the save. Say "use add_items to save that now", or try another `NVIDIA_MODEL`. |
| "Owner key needed" | Tap **Owner** and re-enter the exact `WRITE_KEY`. |

Note: NVIDIA's free endpoints are meant for prototyping and testing; check their terms before sending client traffic through them. Never share your Cloudinary secret, `WRITE_KEY`, NVIDIA key or Cloudflare token.
