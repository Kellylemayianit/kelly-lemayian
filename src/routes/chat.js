import {json,err,body} from '../http.js';import {selectLlm,NO_KEY} from '../llm/index.js';import {DEFS,LABELS,TERMINAL,makeTools} from '../llm/tools.js';
const SYSTEM=(mode)=>`You are the research assistant inside the user's personal market research desk. Today is ${new Date().toISOString().slice(0,10)}.
The user is building a research record and a small fund later. They are strong with software, newer to trading vocabulary. Explain terms in plain words the first time.
The desk is in ${mode==='crypto'?'CRYPTO':'FX'} mode. FX mode covers the US dollar, the euro, EUR/USD, and BTC, ETH and SOL as USD pairs, plus weekly CFTC positioning. Crypto mode covers on-chain data from DefiLlama: chains, protocols, stablecoins and yields. You may use any tool in either mode if the user asks.
Rules:
- Get every number from a tool. Never invent or recall prices, percentages, TVL or positioning. If a tool fails or has no data, say so plainly and say what the user can do (for example run a sync on the Data status screen).
- Write changes as a sign and arrow with a percent, for example "▲ 2.1%" or "▼ 0.8%". Include units. Keep figures in the sentence, not in lists of numbers.
- Keep answers short: usually 2 to 5 sentences. Plain prose; a short list only when it truly helps. No headings, no emojis.
- Do NOT open a chart or table unless the user asks to see, show, plot, chart, compare or tabulate. When they do, call show_chart or show_table, then tell them in one sentence what to look at.
- For comparisons, fetch the data first, then call show_table with only the fetched numbers.
- End most answers with a line like "Sources: CFTC (report date), DefiLlama" naming what you used. Mention when prices are ECB daily reference rates, not live.
- Always finish by calling suggest_followups with 2 or 3 useful next actions, unless the user's message was a greeting.
- Do not tell the user to buy or sell. You can discuss their own thesis, what supports it, and what would prove it wrong.`;
const toMsgs=rows=>{const m=[];for(const r of rows){if(m.length&&m.at(-1).role===r.role)m.at(-1).content+='\n\n'+r.text;else m.push({role:r.role,content:r.text})}while(m.length&&m[0].role!=='user')m.shift();return m};
export async function chats(req,env,m,ctx,u){const{results}=await env.DB.prepare('SELECT id,title,mode,updated_at FROM chats WHERE user_id=? ORDER BY updated_at DESC, id DESC LIMIT 60').bind(u.id).all();return json({items:results})}
export async function getChat(req,env,m,ctx,u){const c=await env.DB.prepare('SELECT id,title,mode FROM chats WHERE id=? AND user_id=?').bind(+m[1],u.id).first();if(!c)return err(404,'No such chat.');
const{results}=await env.DB.prepare('SELECT role,text,extras FROM chat_messages WHERE chat_id=? ORDER BY id').bind(c.id).all();
return json({...c,messages:results.map(r=>{let x={};try{x=JSON.parse(r.extras||'{}')}catch{}return{role:r.role,text:r.text,panels:x.panels||[],chips:x.chips||[]}})})}
export async function removeChat(req,env,m,ctx,u){const c=await env.DB.prepare('DELETE FROM chats WHERE id=? AND user_id=? RETURNING id').bind(+m[1],u.id).first();if(c)await env.DB.prepare('DELETE FROM chat_messages WHERE chat_id=?').bind(+m[1]).run();return json({ok:true})}
export async function chat(req,env,m,ctx,u){const b=await body(req);const text=String(b?.text||'').trim(),mode=b?.mode==='crypto'?'crypto':'fx';
if(!text||text.length>4000)return err(400,'Write a message of 1 to 4000 characters.');const llm=selectLlm(env);if(!llm)return err(503,NO_KEY);
let id=Number.isInteger(b.chat_id)?b.chat_id:null,history=[];
if(id){const c=await env.DB.prepare('SELECT id FROM chats WHERE id=? AND user_id=?').bind(id,u.id).first();if(!c)return err(404,'No such chat.');const{results}=await env.DB.prepare('SELECT role,text FROM (SELECT id,role,text FROM chat_messages WHERE chat_id=? ORDER BY id DESC LIMIT 16) ORDER BY id').bind(id).all();history=results}
else{id=(await env.DB.prepare('INSERT INTO chats(title,mode,user_id) VALUES(?,?,?) RETURNING id').bind(text.slice(0,60),mode,u.id).first()).id}
await env.DB.prepare('INSERT INTO chat_messages(chat_id,role,text) VALUES(?,?,?)').bind(id,'user',text).run();
// If the browser goes away (Stop, a new chat, a closed tab) we cancel the model call too, so nobody pays for an answer nobody will read.
const ac=new AbortController(),{readable,writable}=new TransformStream(),w=writable.getWriter(),enc=new TextEncoder();
const gone=()=>{if(!ac.signal.aborted)ac.abort()};w.closed.catch(gone);
const raw=s=>ac.signal.aborted?Promise.resolve():w.write(enc.encode(s)).catch(gone),send=(e,d)=>raw(`event: ${e}\ndata: ${JSON.stringify(d)}\n\n`);
const panels=[];let chips=[],answer='';const emit=(e,d)=>{if(e==='panel')panels.push(d);if(e==='chips')chips=d.labels;send(e,d)};
const save=async partial=>{await env.DB.prepare('INSERT INTO chat_messages(chat_id,role,text,extras) VALUES(?,?,?,?)').bind(id,'assistant',answer||'(no answer)',JSON.stringify({panels,chips,...(partial?{partial:true}:{})})).run();
await env.DB.prepare("UPDATE chats SET updated_at=strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id=?").bind(id).run()};
ctx.waitUntil((async()=>{const beat=setInterval(()=>raw(': ping\n\n'),15000);// keeps the connection alive while a reasoning model is silent
try{await send('chat',{id,title:text.slice(0,60)});
await llm.run({url:llm.url,key:llm.key,model:llm.model,system:SYSTEM(mode),messages:toMsgs([...history,{role:'user',text}]),tools:DEFS,terminal:TERMINAL,signal:ac.signal,runTool:makeTools(env,emit),onText:t=>{answer+=t;send('text',{t})},onStatus:n=>send('status',{label:LABELS[n]||'Working'})});
await save(false);await send('done',{})}
catch(e){const stopped=ac.signal.aborted;if(!stopped)console.error('chat failed',e);
try{if(answer.trim())await save(true)}catch(x){console.error('could not save the partial answer',x)}
if(!stopped)try{await send('error',{message:String(e.message||e).slice(0,240)})}catch{}}
finally{clearInterval(beat);try{await w.close()}catch{}}})());
return new Response(readable,{headers:{'content-type':'text/event-stream; charset=utf-8','cache-control':'no-store','x-accel-buffering':'no'}})}
