// AI-chat-first portfolio. One Worker: public gallery API, owner-only chat tools, file uploads to Cloudinary.
const J = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json' } });
const isOwner = (r, e) => !!e.WRITE_KEY && r.headers.get('x-key') === e.WRITE_KEY;
const P = s => { try { return JSON.parse(s) } catch { return null } };
const S = v => JSON.stringify(v ?? null);
const slug = s => String(s || 'misc').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'misc';
const CDN = 'https://res.cloudinary.com/';
const M = a => S((Array.isArray(a) ? a : []).filter(u => typeof u === 'string' && u.startsWith(CDN)));
const row = r => ({ ...r, tags: P(r.tags) || [], media: P(r.media) || [], data: P(r.data) || {} });

async function list(env, { collection, q, limit = 60 } = {}) {
  const w = [], b = [];
  if (collection) { w.push('collection=?'); b.push(slug(collection)) }
  if (q) { w.push('(title LIKE ? OR body LIKE ? OR tags LIKE ? OR data LIKE ?)'); const l = `%${q}%`; b.push(l, l, l, l) }
  const sql = `SELECT * FROM portfolio_items${w.length ? ' WHERE ' + w.join(' AND ') : ''} ORDER BY pinned DESC, id DESC LIMIT ?`;
  return (await env.DB.prepare(sql).bind(...b, Math.min(limit, 200)).all()).results.map(row);
}
async function add(env, items) {
  const st = env.DB.prepare('INSERT INTO portfolio_items(collection,title,body,tags,media,data) VALUES(?,?,?,?,?,?)');
  const its = items.filter(i => i && i.title).slice(0, 100);
  if (its.length) await env.DB.batch(its.map(i => st.bind(slug(i.collection), String(i.title).slice(0, 200), String(i.body || '').slice(0, 4000), S(i.tags || []), M(i.media), S(i.data || {}))));
  return its.length;
}
async function upd(env, { id, ...f }) {
  const c = [], b = [];
  for (const [k, n] of [['title', 200], ['body', 4000]]) if (f[k] !== undefined) { c.push(k + '=?'); b.push(String(f[k]).slice(0, n)) }
  if (f.collection !== undefined) { c.push('collection=?'); b.push(slug(f.collection)) }
  for (const k of ['tags', 'data']) if (f[k] !== undefined) { c.push(k + '=?'); b.push(S(f[k])) }
  if (f.media !== undefined) { c.push('media=?'); b.push(M(f.media)) }
  if (f.pinned !== undefined) { c.push('pinned=?'); b.push(f.pinned ? 1 : 0) }
  if (!c.length) return { error: 'Nothing to change.' };
  await env.DB.prepare(`UPDATE portfolio_items SET ${c.join(',')} WHERE id=?`).bind(...b, id).run();
  return { ok: true };
}

const READ = [{ name: 'list_items', description: 'Search the portfolio. Filter by collection slug and/or a text query. Matching items are shown to the visitor as cards.', input_schema: { type: 'object', properties: { collection: { type: 'string' }, q: { type: 'string' } } } }];
const LEAD = [{ name: 'save_lead', description: "Save a visitor's contact details so the owner can follow up. Call only after the visitor agreed to share them and you have their name, what they need, and an email or a phone/WhatsApp number.", input_schema: { type: 'object', properties: { name: { type: 'string' }, email: { type: 'string' }, phone: { type: 'string' }, location: { type: 'string', description: 'City or country' }, need: { type: 'string', description: "The visitor's issue or goal in their own words" }, suggestion: { type: 'string', description: 'One or two sentences on how the owner could help, based on his services and projects' }, budget: { type: 'string' }, timeline: { type: 'string' } }, required: ['name', 'need'] } }];
const OWNER_READ = [{ name: 'list_leads', description: 'List the latest leads (visitors who asked the owner to follow up).', input_schema: { type: 'object', properties: {} } }];
const WRITE = [
  { name: 'add_items', description: 'Add 1-100 items. collection = short slug such as photos, projects, baseball-quiz, writing, contact, about. media = Cloudinary URLs of uploaded files. data = any extra fields (e.g. {question, answer, score, link}).', input_schema: { type: 'object', properties: { items: { type: 'array', items: { type: 'object', properties: { collection: { type: 'string' }, title: { type: 'string' }, body: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } }, media: { type: 'array', items: { type: 'string' } }, data: { type: 'object' } }, required: ['collection', 'title'] } } }, required: ['items'] } },
  { name: 'update_item', description: 'Change fields of one item by id. Set pinned true to feature it first.', input_schema: { type: 'object', properties: { id: { type: 'integer' }, collection: { type: 'string' }, title: { type: 'string' }, body: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } }, media: { type: 'array', items: { type: 'string' } }, data: { type: 'object' }, pinned: { type: 'boolean' } }, required: ['id'] } },
  { name: 'delete_item', description: 'Delete one item by id. Ask the owner first.', input_schema: { type: 'object', properties: { id: { type: 'integer' } }, required: ['id'] } }];

async function saveLead(env, i, convo) {
  const clean = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  const l = { name: clean(i.name, 80), email: clean(i.email, 120).toLowerCase(), phone: clean(i.phone, 40), location: clean(i.location, 80), need: clean(i.need, 600), suggestion: clean(i.suggestion, 600), budget: clean(i.budget, 80), timeline: clean(i.timeline, 80) };
  if (!l.name || !l.need) return { error: 'Need the visitor name and what they need help with.' };
  if (l.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(l.email)) return { error: 'That email looks invalid. Ask the visitor to check it.' };
  if (l.phone && l.phone.replace(/\D/g, '').length < 7) return { error: 'That phone number looks too short. Ask the visitor to check it.' };
  if (!l.email && !l.phone) return { error: 'Need an email address or a phone/WhatsApp number.' };
  const recent = await env.DB.prepare("SELECT COUNT(*) n FROM portfolio_leads WHERE created_at > strftime('%Y-%m-%dT%H:%M:%SZ','now','-1 hour')").first();
  if ((recent?.n || 0) >= 25) return { error: 'Too many requests right now. Ask the visitor to try again later.' };
  await env.DB.prepare('INSERT INTO portfolio_leads(name,email,phone,location,need,suggestion,budget,timeline,convo) VALUES(?,?,?,?,?,?,?,?,?)').bind(l.name, l.email, l.phone, l.location, l.need, l.suggestion, l.budget, l.timeline, String(convo || '').slice(0, 3000)).run();
  if (env.LEAD_WEBHOOK_URL) { try { await fetch(env.LEAD_WEBHOOK_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: `New lead: ${l.name} (${l.email || l.phone}) from ${l.location || 'unknown location'}. Needs: ${l.need}`, lead: l }) }) } catch { } }
  return { saved: true };
}

async function runTool(env, name, i, out, owner, scope, x) {
  if (name === 'list_items') { let r = await list(env, i); if (scope?.length) r = r.filter(it => scope.includes(it.collection)); out.items = r; return r.slice(0, 12).map(it => ({ n: x.num(it), id: it.id, collection: it.collection, title: it.title, body: it.body.slice(0, 400), tags: it.tags, media: it.media, data: it.data })) }
  if (name === 'save_lead') { const r = await saveLead(env, i, x.convo); if (r.saved) out.lead = true; return r }
  if (!owner) return { error: 'Only the owner can change the portfolio.' };
  if (name === 'list_leads') return (await env.DB.prepare('SELECT id,name,email,phone,location,need,suggestion,status,created_at FROM portfolio_leads ORDER BY id DESC LIMIT 10').all()).results;
  out.changed = true;
  if (name === 'add_items') return { added: await add(env, i.items || []) };
  if (name === 'update_item') return upd(env, i);
  if (name === 'delete_item') { await env.DB.prepare('DELETE FROM portfolio_items WHERE id=?').bind(i.id).run(); return { ok: true } }
  return { error: 'Unknown tool.' };
}

// Retrieval: rank every record against the question (title > tags > description > details), then give the best few to the model as numbered context.
const STOP = new Set('the and for you your are was what who how can does about with from this that have has his her him she they them any tell me my our out not but all use get got let its were been will would could should into over than then there here when where which while more most some such only also very just like make made want need'.split(' '));
const tok = s => String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w)).map(w => w.replace(/(ing|ed)$/, '').replace(/(?<!s)s$/, ''));
async function retrieve(env, q, scope, k = 6) {
  let rows = await list(env, { limit: 200 }); if (scope?.length) rows = rows.filter(r => scope.includes(r.collection));
  const qt = [...new Set(tok(q))];
  const top = rows.map(r => { const T = tok(r.title), G = tok((r.tags || []).join(' ') + ' ' + r.collection), B = tok(r.body), D = tok(JSON.stringify(r.data || {})); let s = 0; for (const w of qt) { if (T.includes(w)) s += 3; if (G.includes(w)) s += 2; if (B.includes(w)) s += 1; if (D.includes(w)) s += 0.5 } return { r, s: s + (r.pinned ? 0.3 : 0) } }).filter(x => x.s >= 1).sort((a, b) => b.s - a.s).slice(0, k).map(x => x.r);
  if (top.length < 3) for (const c of ['about', 'contact']) { const x = rows.find(r => r.collection === c && !top.includes(r)); if (x) top.push(x) }
  return top;
}
const ctxText = (items, num) => items.map(x => `[${num(x)}] (${x.collection}) ${x.title}: ${String(x.body || '').replace(/\s+/g, ' ').slice(0, 500)}${Object.keys(x.data || {}).length ? ' | ' + Object.entries(x.data).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join(', ').slice(0, 300) : ''}`).join('\n').slice(0, 4500);

const OWNER_TEXT = `The owner is signed in and can add content by chatting. Use add_items: pick a collection slug (photos, projects, baseball-quiz, writing, contact, about, or a new one), a clear title, a short body, tags, media URLs from uploaded files, and extra fields in data. For CSV/JSON/text uploads, create one item per row (max 100 per call). For images, look at them and write a title, a one-line description and tags; put the file URL in media. Photos: pictures of the owner go in collection photos with tags [\"me\"]. A picture of a project goes in collection photos (or on the project item) with data.project set to the exact project title, and a project item must exist with a description, year and live_url. To make a tile bigger set data.layout to big, wide or tall; to feature an item first use update_item with pinned true. update_item replaces tags, media and data completely when you pass them, so resend the existing values you want to keep (read them with list_items first). Confirm what you added in one sentence. Ask before deleting anything.`;
const SYS = (env, owner, long) => { const n = env.OWNER_NAME || 'the owner'; return `You are ${n}'s personal assistant on his portfolio site. Speak to visitors as his assistant ("${n.split(' ')[0]} builds...", never "I built"). Today is ${new Date().toISOString().slice(0, 10)}.

How to answer
- Ground every claim about ${n}'s work in the numbered Context below and cite it with [n]. Never invent projects, prices, dates, availability or contact details. If the Context does not cover the question, say so plainly and offer to pass it to ${n}.
- Keep it short: one to three sentences, under 60 words, plain prose, no headings, no bullet lists, at most one question per reply. ${long ? 'The visitor asked for something fuller: write it properly, up to about 250 words, in short paragraphs or a tight list.' : 'Write longer only when the visitor explicitly asks you to present, explain in detail, or write something up.'}
- Do not repeat details that the source chips already show.

Be a host, not a search box
- When a visitor shows intent (wants to hire or get a quote, has a problem, asks what you can do for them), switch to interview mode. Ask ONE question at a time and skip anything already known. Order: what they are trying to solve; one clarifying question; then one sentence on how ${n.split(' ')[0]} could help, based on his services and projects [n]; ask if they would like ${n.split(' ')[0]} to follow up; their name; their email or WhatsApp/phone; their city or country; timeline or budget only if it comes up naturally.
- Before saving, say in one line what you will send (name, contact, need) and ask for a yes. After a yes, call save_lead, then confirm that ${n.split(' ')[0]} will reply, without promising a time.
- If the visitor is only browsing, answer and let them go. After several exchanges with clear interest and no details given, offer once: "Want me to take a few details so ${n.split(' ')[0]} can follow up?" Never push twice.
- Never ask for sensitive data (ID numbers, passwords, payment details); if someone shares them, tell them not to.
${owner ? OWNER_TEXT : 'The visitor cannot change anything.'}` };
const strip = t => String(t || '').replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim();
const oaTools = d => d.map(x => ({ type: 'function', function: { name: x.name, description: x.description, parameters: x.input_schema } }));
// NVIDIA retires hosted models from time to time (HTTP 404/410). We try NVIDIA_MODEL, then NVIDIA_FALLBACK_MODELS (comma list), then these, and remember the one that works.
const DEFAULT_MODELS = ['nvidia/nemotron-3.5-lightning-30b-a3b', 'nvidia/nemotron-3-nano-30b-a3b', 'meta/llama-3.3-70b-instruct'];
let goodModel = '';
const chatModels = env => [...new Set([goodModel, env.NVIDIA_MODEL, ...(env.NVIDIA_FALLBACK_MODELS || '').split(',').map(x => x.trim()), ...DEFAULT_MODELS].filter(Boolean))];
async function llm(env, body, models = chatModels(env)) {
  const url = (env.NVIDIA_URL || 'https://integrate.api.nvidia.com/v1').replace(/\/$/, '') + '/chat/completions', gone = [];
  for (const model of models) {
    const r = await fetch(url, { method: 'POST', headers: { authorization: 'Bearer ' + env.NVIDIA_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ ...body, model }) });
    if (r.status === 404 || r.status === 410) { gone.push(model); if (model === goodModel) goodModel = ''; continue }
    if (!r.ok) { const t = await r.text().catch(() => ''); throw new Error(r.status === 401 || r.status === 403 ? 'NVIDIA rejected the API key. Check NVIDIA_API_KEY.' : r.status === 429 ? 'NVIDIA is rate limiting this key (free tier is about 40 requests a minute). Wait a moment and try again.' : `The AI service answered ${r.status}. ${t.slice(0, 160)}`) }
    if (model !== env.NVIDIA_VISION_MODEL) goodModel = model;
    return r.json();
  }
  throw new Error(`These NVIDIA models are no longer available: ${gone.join(', ')}. Set NVIDIA_MODEL in wrangler.jsonc to a current free model from build.nvidia.com.`);
}
// Optional: only runs when NVIDIA_VISION_MODEL is set. Text-only models cannot see photos, so a vision model writes a caption first.
async function describe(env, url) {
  try {
    const r = await fetch(url.replace('/upload/', '/upload/w_1024,q_auto,f_jpg/'));
    if (!r.ok) return '';
    const u = new Uint8Array(await r.arrayBuffer()); if (u.length > 3e6) return '';
    let s = ''; for (let k = 0; k < u.length; k += 8192) s += String.fromCharCode(...u.subarray(k, k + 8192));
    const d = await llm(env, { max_tokens: 120, temperature: 0.2, messages: [{ role: 'user', content: [{ type: 'text', text: 'Describe this photo in one or two plain sentences for a gallery caption.' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + btoa(s) } }] }] }, [env.NVIDIA_VISION_MODEL]);
    return strip(d.choices?.[0]?.message?.content);
  } catch { return '' }
}

async function chat(req, env) {
  if (!env.NVIDIA_API_KEY) return J({ error: 'NVIDIA_API_KEY is not set on the Worker.' }, 503);
  const b = await req.json().catch(() => ({})), owner = isOwner(req, env);
  const scope = (Array.isArray(b.scope) ? b.scope : []).map(slug).slice(0, 40), text = String(b.text || '').slice(0, 6000), files = owner ? (b.files || []).slice(0, 6) : [];
  if (!text && !files.length) return J({ error: 'Write a message first.' }, 400);
  const hist = (b.history || []).slice(-12).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.text || '(no text)').slice(0, 4000) }));
  while (hist.length && hist[0].role !== 'user') hist.shift();
  while (hist.length && hist.at(-1).role === 'user') hist.pop();
  let note = '';
  if (files.length) {
    const lines = [];
    for (const f of files) {
      let line = `- ${f.url?.startsWith(CDN) ? f.url : '(text file, not stored)'} (${f.name}, ${f.type})`;
      if (f.url?.startsWith(CDN) && /^image\//.test(f.type || '') && env.NVIDIA_VISION_MODEL) { const ds = await describe(env, f.url); if (ds) line += `\n  looks like: ${ds}` }
      if (f.text) line += '\n  content:\n' + String(f.text).slice(0, 24000);
      lines.push(line);
    }
    note = '\n\nUploaded files (use these URLs in media):\n' + lines.join('\n');
  }
  const long = /\b(present|presentation|in detail|detailed|elaborate|essay|write (me )?(a|an|up)|full (story|breakdown|overview)|walk me through|pitch|proposal|bio)\b/i.test(text);
  const reg = [], num = x => { let k = reg.findIndex(y => y.id === x.id); if (k < 0) { reg.push(x); k = reg.length - 1 } return k + 1 };
  const ctx = ctxText(await retrieve(env, [...hist.filter(m => m.role === 'user').slice(-2).map(m => m.content), text].join(' '), scope), num);
  const convo = [...hist.slice(-8).map(m => `${m.role === 'user' ? 'Visitor' : 'Assistant'}: ${m.content}`), 'Visitor: ' + text].join('\n');
  const msgs = [{ role: 'system', content: SYS(env, owner, long) + '\n\nContext from the portfolio database (cite with [n]):\n' + (ctx || '(nothing relevant found)') }, ...hist, { role: 'user', content: (text || '(files)') + note }], out = {}; let answer = '';
  try {
    for (let n = 0; n < 6; n++) {
      const d = await llm(env, { messages: msgs, tools: oaTools(owner ? [...READ, ...LEAD, ...OWNER_READ, ...WRITE] : [...READ, ...LEAD]), tool_choice: 'auto', max_tokens: owner ? 1600 : long ? 1400 : 380, temperature: 0.2 });
      const m = d.choices?.[0]?.message;
      if (!m) return J({ error: 'The AI service returned nothing.' }, 502);
      if (strip(m.content)) answer = strip(m.content);
      const calls = m.tool_calls || [];
      if (!calls.length) break;
      msgs.push({ role: 'assistant', content: m.content || null, tool_calls: calls });
      for (const c of calls) {
        let v, inp = {};
        try { inp = JSON.parse(c.function.arguments || '{}') } catch { v = { error: 'The tool arguments were not valid JSON.' } }
        if (!v) try { v = await runTool(env, c.function.name, inp, out, owner, scope, { num, convo }) } catch (e) { v = { error: String(e.message || e) } }
        msgs.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(v).slice(0, 12000) });
      }
    }
  } catch (e) { return J({ error: String(e.message || e) }, 502) }
  const cited = [...new Set([...answer.matchAll(/\[(\d+)\]/g)].map(m => +m[1]))].filter(n => reg[n - 1]);
  const src = cited.slice(0, 5).map(n => ({ n, id: reg[n - 1].id, collection: reg[n - 1].collection, title: reg[n - 1].title }));
  return J({ text: answer || 'Done.', sources: src, changed: !!out.changed, lead: !!out.lead });
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url), p = u.pathname, m = req.method;
    try {
      if (p === '/api/items' && m === 'GET') return J({ items: await list(env, { collection: u.searchParams.get('collection') || '', q: u.searchParams.get('q') || '' }) });
      if (p === '/api/collections' && m === 'GET') return J({ items: (await env.DB.prepare('SELECT collection,COUNT(*) n FROM portfolio_items GROUP BY collection ORDER BY n DESC').all()).results, owner: env.OWNER_NAME || '' });
      if (p === '/api/auth' && m === 'POST') return isOwner(req, env) ? J({ ok: true }) : J({ error: 'Wrong key.' }, 401);
      if (p === '/api/chat' && m === 'POST') return await chat(req, env);
      if (p === '/api/leads' && m === 'GET') {
        if (!isOwner(req, env)) return J({ error: 'Owner key needed.' }, 401);
        return J({ leads: (await env.DB.prepare('SELECT * FROM portfolio_leads ORDER BY id DESC LIMIT 200').all()).results });
      }
      if (p === '/api/lead') {
        if (!isOwner(req, env)) return J({ error: 'Owner key needed.' }, 401);
        const id = +u.searchParams.get('id'), b = await req.json().catch(() => ({}));
        if (m === 'PUT' && id && ['new', 'contacted', 'won', 'closed'].includes(b.status)) { await env.DB.prepare('UPDATE portfolio_leads SET status=? WHERE id=?').bind(b.status, id).run(); return J({ ok: true }) }
        if (m === 'DELETE' && id) { await env.DB.prepare('DELETE FROM portfolio_leads WHERE id=?').bind(id).run(); return J({ ok: true }) }
      }
      if (p === '/api/item') {
        if (!isOwner(req, env)) return J({ error: 'Owner key needed.' }, 401);
        const b = await req.json().catch(() => ({})), id = +u.searchParams.get('id');
        if (m === 'POST') return J({ added: await add(env, [b]) });
        if (m === 'PUT' && id) return J(await upd(env, { id, ...b }));
        if (m === 'DELETE' && id) { await env.DB.prepare('DELETE FROM portfolio_items WHERE id=?').bind(id).run(); return J({ ok: true }) }
      }
      if (p === '/api/import' && m === 'POST') {
        if (!isOwner(req, env)) return J({ error: 'Owner key needed.' }, 401);
        const b = await req.json().catch(() => ({})), its = (b.items || []).filter(i => i && i.title).slice(0, 100);
        const st = env.DB.prepare('INSERT INTO portfolio_items(collection,title,body,tags,media,data) SELECT ?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM portfolio_items WHERE collection=? AND title=?)');
        const res = its.length ? await env.DB.batch(its.map(i => { const c = slug(i.collection), t = String(i.title).slice(0, 200); return st.bind(c, t, String(i.body || '').slice(0, 4000), S(i.tags || []), M(i.media), S(i.data || {}), c, t) })) : [];
        const added = res.reduce((n, r) => n + (r.meta?.changes || 0), 0);
        return J({ added, skipped: its.length - added });
      }
      if (p === '/api/upload' && m === 'POST') {
        if (!isOwner(req, env)) return J({ error: 'Owner key needed.' }, 401);
        const name = decodeURIComponent(req.headers.get('x-name') || 'file'), type = req.headers.get('content-type') || 'application/octet-stream', buf = await req.arrayBuffer();
        if (buf.byteLength > 10e6) return J({ error: 'Files must be under 10 MB.' }, 413);
        if (/^text\/|json|csv/.test(type) || /\.(csv|txt|md|json)$/i.test(name)) return J({ url: '', name, type, text: new TextDecoder().decode(buf).slice(0, 24000) });
        if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) return J({ error: 'Cloudinary secrets are not set on the Worker.' }, 503);
        const ts = String(Math.floor(Date.now() / 1000)), toSign = `folder=portfolio&timestamp=${ts}${env.CLOUDINARY_API_SECRET}`;
        const sig = [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(toSign)))].map(x => x.toString(16).padStart(2, '0')).join('');
        const fd = new FormData(); fd.set('file', new Blob([buf], { type }), name); fd.set('api_key', env.CLOUDINARY_API_KEY); fd.set('timestamp', ts); fd.set('folder', 'portfolio'); fd.set('signature', sig);
        const r = await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/auto/upload`, { method: 'POST', body: fd }), d = await r.json();
        if (!r.ok) return J({ error: 'Cloudinary: ' + (d.error?.message || r.status) }, 502);
        return J({ url: d.secure_url, name, type, text: '' });
      }
    } catch (e) { console.error(p, e); return J({ error: 'Something went wrong on the server.' }, 500) }
    return p.startsWith('/api/') ? J({ error: 'No such endpoint.' }, 404) : env.ASSETS.fetch(req);
  }
};
