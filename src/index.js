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
  const sql = `SELECT * FROM items${w.length ? ' WHERE ' + w.join(' AND ') : ''} ORDER BY pinned DESC, id DESC LIMIT ?`;
  return (await env.DB.prepare(sql).bind(...b, Math.min(limit, 200)).all()).results.map(row);
}
async function add(env, items) {
  const st = env.DB.prepare('INSERT INTO items(collection,title,body,tags,media,data) VALUES(?,?,?,?,?,?)');
  const its = items.filter(i => i && i.title).slice(0, 100);
  if (its.length) await env.DB.batch(its.map(i => st.bind(slug(i.collection), String(i.title).slice(0, 200), String(i.body || '').slice(0, 4000), S(i.tags || []), M(i.media), S(i.data || {}))));
  return its.length;
}
async function upd(env, { id, ...f }) {
  const c = [], b = [];
  for (const k of ['title', 'body']) if (f[k] !== undefined) { c.push(k + '=?'); b.push(String(f[k])) }
  if (f.collection !== undefined) { c.push('collection=?'); b.push(slug(f.collection)) }
  for (const k of ['tags', 'data']) if (f[k] !== undefined) { c.push(k + '=?'); b.push(S(f[k])) }
  if (f.media !== undefined) { c.push('media=?'); b.push(M(f.media)) }
  if (f.pinned !== undefined) { c.push('pinned=?'); b.push(f.pinned ? 1 : 0) }
  if (!c.length) return { error: 'Nothing to change.' };
  await env.DB.prepare(`UPDATE items SET ${c.join(',')} WHERE id=?`).bind(...b, id).run();
  return { ok: true };
}

const READ = [{ name: 'list_items', description: 'Search the portfolio. Filter by collection slug and/or a text query. Matching items are shown to the visitor as cards.', input_schema: { type: 'object', properties: { collection: { type: 'string' }, q: { type: 'string' } } } }];
const WRITE = [
  { name: 'add_items', description: 'Add 1-100 items. collection = short slug such as photos, projects, baseball-quiz, writing, contact, about. media = Cloudinary URLs of uploaded files. data = any extra fields (e.g. {question, answer, score, link}).', input_schema: { type: 'object', properties: { items: { type: 'array', items: { type: 'object', properties: { collection: { type: 'string' }, title: { type: 'string' }, body: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } }, media: { type: 'array', items: { type: 'string' } }, data: { type: 'object' } }, required: ['collection', 'title'] } } }, required: ['items'] } },
  { name: 'update_item', description: 'Change fields of one item by id. Set pinned true to feature it first.', input_schema: { type: 'object', properties: { id: { type: 'integer' }, collection: { type: 'string' }, title: { type: 'string' }, body: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } }, media: { type: 'array', items: { type: 'string' } }, data: { type: 'object' }, pinned: { type: 'boolean' } }, required: ['id'] } },
  { name: 'delete_item', description: 'Delete one item by id. Ask the owner first.', input_schema: { type: 'object', properties: { id: { type: 'integer' } }, required: ['id'] } }];

async function runTool(env, name, i, out, owner) {
  if (name === 'list_items') { const r = await list(env, i); out.items = r; return r.map(x => ({ id: x.id, collection: x.collection, title: x.title, body: x.body.slice(0, 400), tags: x.tags, media: x.media, data: x.data })) }
  if (!owner) return { error: 'Only the owner can change the portfolio.' };
  out.changed = true;
  if (name === 'add_items') return { added: await add(env, i.items || []) };
  if (name === 'update_item') return upd(env, i);
  if (name === 'delete_item') { await env.DB.prepare('DELETE FROM items WHERE id=?').bind(i.id).run(); return { ok: true } }
  return { error: 'Unknown tool.' };
}

const SYS = (env, owner) => `You are the assistant inside the personal portfolio of ${env.OWNER_NAME || 'the owner'}. Today is ${new Date().toISOString().slice(0, 10)}.
Visitors browse a gallery and chat with you. Answer only from list_items results; never invent projects, dates, scores or contact details. Call list_items before answering anything about the owner's work, so matching items appear as cards. If nothing matches, say so. Keep answers short, plain prose, no headings.
${owner ? `The owner is signed in and can add content by chatting. Use add_items: pick a collection slug (photos, projects, baseball-quiz, writing, contact, about, or a new one), a clear title, a short body, tags, media URLs from uploaded files, and extra fields in data. For CSV/JSON/text uploads, create one item per row (max 100 per call). For images, look at them and write a title, a one-line description and tags; put the file URL in media. Confirm what you added in one sentence. Ask before deleting anything.` : 'The visitor cannot change anything.'}`;

async function chat(req, env) {
  if (!env.ANTHROPIC_API_KEY) return J({ error: 'ANTHROPIC_API_KEY is not set on the Worker.' }, 503);
  const b = await req.json().catch(() => ({})), owner = isOwner(req, env);
  const text = String(b.text || '').slice(0, 6000), files = owner ? (b.files || []).slice(0, 6) : [];
  if (!text && !files.length) return J({ error: 'Write a message first.' }, 400);
  const hist = (b.history || []).slice(-12).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.text || '(no text)').slice(0, 4000) }));
  while (hist.length && hist[0].role !== 'user') hist.shift();
  while (hist.length && hist.at(-1).role === 'user') hist.pop();
  const content = [];
  for (const f of files) if (f.url?.startsWith(CDN) && /^image\//.test(f.type || '')) content.push({ type: 'image', source: { type: 'url', url: f.url.replace('/upload/', '/upload/w_1200,q_auto,f_jpg/') } });
  content.push({ type: 'text', text: text + (files.length ? '\n\nUploaded files (use these URLs in media):\n' + files.map(f => `- ${f.url || '(text file, not stored)'} (${f.name}, ${f.type})${f.text ? '\n  content:\n' + f.text : ''}`).join('\n') : '') });
  const msgs = [...hist, { role: 'user', content }], out = {}; let answer = '';
  for (let n = 0; n < 6; n++) {
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model: env.ANTHROPIC_MODEL || 'claude-sonnet-5-5', max_tokens: 1500, system: SYS(env, owner), tools: owner ? [...READ, ...WRITE] : READ, messages: msgs }) });
    const d = await r.json();
    if (!r.ok) return J({ error: d.error?.message || 'The AI request failed.' }, 502);
    msgs.push({ role: 'assistant', content: d.content });
    answer += d.content.filter(c => c.type === 'text').map(c => c.text).join('');
    const calls = d.content.filter(c => c.type === 'tool_use');
    if (d.stop_reason !== 'tool_use' || !calls.length) break;
    const res = [];
    for (const c of calls) { let v; try { v = await runTool(env, c.name, c.input || {}, out, owner) } catch (e) { v = { error: String(e.message || e) } } res.push({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify(v).slice(0, 12000) }) }
    msgs.push({ role: 'user', content: res });
  }
  return J({ text: answer.trim() || 'Done.', items: (out.items || []).slice(0, 12), changed: !!out.changed });
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url), p = u.pathname, m = req.method;
    try {
      if (p === '/api/items' && m === 'GET') return J({ items: await list(env, { collection: u.searchParams.get('collection') || '', q: u.searchParams.get('q') || '' }) });
      if (p === '/api/collections' && m === 'GET') return J({ items: (await env.DB.prepare('SELECT collection,COUNT(*) n FROM items GROUP BY collection ORDER BY n DESC').all()).results });
      if (p === '/api/auth' && m === 'POST') return isOwner(req, env) ? J({ ok: true }) : J({ error: 'Wrong key.' }, 401);
      if (p === '/api/chat' && m === 'POST') return await chat(req, env);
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
