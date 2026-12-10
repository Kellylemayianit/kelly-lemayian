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
const WRITE = [
  { name: 'add_items', description: 'Add 1-100 items. collection = short slug such as photos, projects, baseball-quiz, writing, contact, about. media = Cloudinary URLs of uploaded files. data = any extra fields (e.g. {question, answer, score, link}).', input_schema: { type: 'object', properties: { items: { type: 'array', items: { type: 'object', properties: { collection: { type: 'string' }, title: { type: 'string' }, body: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } }, media: { type: 'array', items: { type: 'string' } }, data: { type: 'object' } }, required: ['collection', 'title'] } } }, required: ['items'] } },
  { name: 'update_item', description: 'Change fields of one item by id. Set pinned true to feature it first.', input_schema: { type: 'object', properties: { id: { type: 'integer' }, collection: { type: 'string' }, title: { type: 'string' }, body: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } }, media: { type: 'array', items: { type: 'string' } }, data: { type: 'object' }, pinned: { type: 'boolean' } }, required: ['id'] } },
  { name: 'delete_item', description: 'Delete one item by id. Ask the owner first.', input_schema: { type: 'object', properties: { id: { type: 'integer' } }, required: ['id'] } }];

async function runTool(env, name, i, out, owner, scope) {
  if (name === 'list_items') { let r = await list(env, i); if (scope?.length) r = r.filter(x => scope.includes(x.collection)); out.items = r; return r.map((x, k) => ({ n: k + 1, id: x.id, collection: x.collection, title: x.title, body: x.body.slice(0, 400), tags: x.tags, media: x.media, data: x.data })) }
  if (!owner) return { error: 'Only the owner can change the portfolio.' };
  out.changed = true;
  if (name === 'add_items') return { added: await add(env, i.items || []) };
  if (name === 'update_item') return upd(env, i);
  if (name === 'delete_item') { await env.DB.prepare('DELETE FROM portfolio_items WHERE id=?').bind(i.id).run(); return { ok: true } }
  return { error: 'Unknown tool.' };
}

const SYS = (env, owner) => `You are the assistant inside the personal portfolio of ${env.OWNER_NAME || 'the owner'}. Today is ${new Date().toISOString().slice(0, 10)}.
Visitors browse a gallery and chat with you. Answer only from list_items results; never invent projects, dates, scores or contact details. Call list_items before answering anything about the owner's work, so matching items appear as cards. If nothing matches, say so. Answer in at most three short sentences of plain prose, no headings, no lists. Cite the items you used with their [n] numbers from list_items, like [1] or [2]; the visitor sees them as small source chips, so do not repeat item details. Never say you added, changed or deleted something unless the tool result confirms it.
${owner ? `The owner is signed in and can add content by chatting. Use add_items: pick a collection slug (photos, projects, baseball-quiz, writing, contact, about, or a new one), a clear title, a short body, tags, media URLs from uploaded files, and extra fields in data. For CSV/JSON/text uploads, create one item per row (max 100 per call). For images, look at them and write a title, a one-line description and tags; put the file URL in media. Photos: pictures of the owner go in collection photos with tags [\"me\"]. A picture of a project goes in collection photos (or on the project item) with data.project set to the exact project title, and a project item must exist with a description, year and live_url. To make a tile bigger set data.layout to big, wide or tall; to feature an item first use update_item with pinned true. update_item replaces tags, media and data completely when you pass them, so resend the existing values you want to keep (read them with list_items first). Confirm what you added in one sentence. Ask before deleting anything.` : 'The visitor cannot change anything.'}`;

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
  const msgs = [{ role: 'system', content: SYS(env, owner) }, ...hist, { role: 'user', content: (text || '(files)') + note }], out = {}; let answer = '';
  try {
    for (let n = 0; n < 6; n++) {
      const d = await llm(env, { messages: msgs, tools: oaTools(owner ? [...READ, ...WRITE] : READ), tool_choice: 'auto', max_tokens: 1600, temperature: 0.2 });
      const m = d.choices?.[0]?.message;
      if (!m) return J({ error: 'The AI service returned nothing.' }, 502);
      if (strip(m.content)) answer = strip(m.content);
      const calls = m.tool_calls || [];
      if (!calls.length) break;
      msgs.push({ role: 'assistant', content: m.content || null, tool_calls: calls });
      for (const c of calls) {
        let v, inp = {};
        try { inp = JSON.parse(c.function.arguments || '{}') } catch { v = { error: 'The tool arguments were not valid JSON.' } }
        if (!v) try { v = await runTool(env, c.function.name, inp, out, owner, scope) } catch (e) { v = { error: String(e.message || e) } }
        msgs.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(v).slice(0, 12000) });
      }
    }
  } catch (e) { return J({ error: String(e.message || e) }, 502) }
  const pool = out.items || [], cited = [...new Set([...answer.matchAll(/\[(\d+)\]/g)].map(m => +m[1]))].filter(n => pool[n - 1]);
  const src = (cited.length ? cited : pool.slice(0, 3).map((_, k) => k + 1)).slice(0, 5).map(n => ({ n, id: pool[n - 1].id, collection: pool[n - 1].collection, title: pool[n - 1].title }));
  return J({ text: answer || 'Done.', sources: src, changed: !!out.changed });
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url), p = u.pathname, m = req.method;
    try {
      if (p === '/api/items' && m === 'GET') return J({ items: await list(env, { collection: u.searchParams.get('collection') || '', q: u.searchParams.get('q') || '' }) });
      if (p === '/api/collections' && m === 'GET') return J({ items: (await env.DB.prepare('SELECT collection,COUNT(*) n FROM portfolio_items GROUP BY collection ORDER BY n DESC').all()).results, owner: env.OWNER_NAME || '' });
      if (p === '/api/auth' && m === 'POST') return isOwner(req, env) ? J({ ok: true }) : J({ error: 'Wrong key.' }, 401);
      if (p === '/api/chat' && m === 'POST') return await chat(req, env);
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
