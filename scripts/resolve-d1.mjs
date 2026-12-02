// Finds your existing D1 database and writes its id into wrangler.jsonc, so no id is ever pasted by hand.
// Picks: repo variable D1_DATABASE_NAME if set; else the only database whose name contains "kaelen"; else the only database.
// If there are no databases at all, creates one called lord-kaelen. If it cannot decide, it stops and lists your databases.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const run = c => execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const list = () => { const o = process.env.D1_LIST_JSON || run('npx --yes wrangler@4 d1 list --json'); return JSON.parse(o.slice(o.indexOf('['), o.lastIndexOf(']') + 1)) };
let dbs = list(), want = (process.env.D1_DATABASE_NAME || '').trim(), pick;
if (want) pick = dbs.find(d => d.name === want);
else {
  const k = dbs.filter(d => /kaelen/i.test(d.name));
  pick = k.length === 1 ? k[0] : dbs.length === 1 ? dbs[0] : null;
}
if (!pick && !want && dbs.length === 0) { run('npx --yes wrangler@4 d1 create lord-kaelen'); dbs = list(); pick = dbs.find(d => d.name === 'lord-kaelen') }
if (!pick) { console.error(`Could not choose a D1 database${want ? ` named "${want}"` : ''}. Your databases: ${dbs.map(d => d.name).join(', ') || '(none)'}.\nAdd a repository variable D1_DATABASE_NAME (GitHub → Settings → Secrets and variables → Actions → Variables) with the exact name, then re-run.`); process.exit(1) }
const cfg = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));
cfg.d1_databases[0].database_name = pick.name; cfg.d1_databases[0].database_id = pick.uuid;
writeFileSync('wrangler.jsonc', JSON.stringify(cfg, null, 2) + '\n');
console.log(`Using D1 database "${pick.name}" (${pick.uuid})`);
