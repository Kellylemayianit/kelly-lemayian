// "Ask about this report": a small chat scoped to one report. It may look up live DefiLlama and market data, and each client gets 5 questions a day.
import {json,err,body} from '../http.js';import {selectLlm,NO_KEY} from '../llm/index.js';import {DEFS,LABELS,makeTools} from '../llm/tools.js';
export const DAILY=5;
const USE=new Set(['get_prices','get_positioning','get_thesis','get_crypto_flow','search_defi','defi_detail','suggest_followups']),TOOLS=DEFS.filter(d=>USE.has(d.name));
// "Today" rolls over at midnight in this UTC offset. Default +3 (Nairobi).
const dayOf=env=>new Date(Date.now()+(env.ASK_DAY_OFFSET_HOURS===undefined?3:+env.ASK_DAY_OFFSET_HOURS||0)*36e5).toISOString().slice(0,10);
const ACCESS='r.audience=\'all\' OR rr.user_id IS NOT NULL';
const find=(env,id,u)=>env.DB.prepare(`SELECT r.id,r.title,r.body,r.summary,r.market FROM reports r LEFT JOIN report_recipients rr ON rr.report_id=r.id AND rr.user_id=? WHERE r.id=? AND (${u.role==='owner'?'1=1':ACCESS})`).bind(u.id,id).first();
const used=(env,u)=>env.DB.prepare("SELECT COUNT(*) AS n FROM ask_log WHERE user_id=? AND day=? AND status<>'failed'").bind(u.id,dayOf(env)).first().then(r=>r.n);
const SYSTEM=r=>`You answer a client's questions about ONE research report written by their analyst. Today is ${new Date().toISOString().slice(0,10)}.
The report is in the ${r.market==='crypto'?'crypto':'FX'} market.
REPORT TITLE: ${r.title}
${r.summary?'SHORT VERSION: '+r.summary+'\n':''}REPORT TEXT:
${r.body.slice(0,6000)}
Rules:
- Stay on this report and the live data around it. For anything else, say in one sentence that you can only help with this report and the data behind it.
- You may use the tools to look up live DefiLlama or market data. Every number you state must come from the report text or from a tool. Never recall or invent numbers.
- Say where each fact comes from: "the report says" or the data source, with its date when you have one.
- Plain words, 2 to 5 sentences, no headings, no emojis. Write changes as ▲ 2.1% or ▼ 0.8%.
- You do not give financial advice. Do not tell anyone to buy, sell or hold. You can explain what the report argues and what would prove it wrong.
- Finish by calling suggest_followups with 2 short follow-up questions about this report, unless the question was a greeting.`;
export async function history(req,env,m,ctx,u){const id=+m[1];if(!await find(env,id,u))return err(404,'No such report.');
const{results}=await env.DB.prepare("SELECT q,a,lookups FROM (SELECT id,q,a,lookups FROM ask_log WHERE user_id=? AND report_id=? AND status='done' ORDER BY id DESC LIMIT 20) ORDER BY id").bind(u.id,id).all();
const n=await used(env,u);return json({limit:DAILY,left:u.role==='owner'?null:Math.max(0,DAILY-n),items:results.map(r=>({q:r.q,a:r.a,lookups:JSON.parse(r.lookups||'[]')}))})}
export async function ask(req,env,m,ctx,u){const id=+m[1],b=await body(req),q=String(b?.q||'').replace(/\s+/g,' ').trim();
if(q.length<2||q.length>500)return err(400,'Write a question of 2 to 500 characters.');
const r=await find(env,id,u);if(!r)return err(404,'No such report.');const llm=selectLlm(env,'text');if(!llm)return err(503,NO_KEY);
// the free NVIDIA key is shared by everyone, so there is a ceiling on how many answers may start per minute
const perMin=+env.ASK_PER_MINUTE||20,since=new Date(Date.now()-6e4).toISOString().replace(/\.\d+Z$/,'Z');
if((await env.DB.prepare("SELECT COUNT(*) AS n FROM ask_log WHERE created_at>? AND status<>'failed'").bind(since).first()).n>=perMin)return err(429,'The assistant is busy right now. Try again in a minute. This did not use one of your questions.');
const owner=u.role==='owner',day=dayOf(env);
// one statement both checks the limit and takes the slot, so two quick taps cannot get a sixth question
const row=await env.DB.prepare("INSERT INTO ask_log(user_id,report_id,day,q) SELECT ?,?,?,? WHERE ?=1 OR (SELECT COUNT(*) FROM ask_log WHERE user_id=? AND day=? AND status<>'failed')<? RETURNING id").bind(u.id,id,day,q,owner?1:0,u.id,day,DAILY).first();
if(!row)return err(429,`You have used your ${DAILY} questions for today. They come back at midnight (Nairobi time).`);
const left=owner?null:Math.max(0,DAILY-await used(env,u));
const{results:past}=await env.DB.prepare("SELECT q,a FROM (SELECT id,q,a FROM ask_log WHERE user_id=? AND report_id=? AND status='done' AND id<? ORDER BY id DESC LIMIT 4) ORDER BY id").bind(u.id,id,row.id).all();
const msgs=[];for(const p of past){msgs.push({role:'user',content:p.q},{role:'assistant',content:p.a})}msgs.push({role:'user',content:q});
const ac=new AbortController(),{readable,writable}=new TransformStream(),w=writable.getWriter(),enc=new TextEncoder(),gone=()=>{if(!ac.signal.aborted)ac.abort()};w.closed.catch(gone);
const raw=s=>ac.signal.aborted?Promise.resolve():w.write(enc.encode(s)).catch(gone),send=(e,d)=>raw(`event: ${e}\ndata: ${JSON.stringify(d)}\n\n`);
let answer='';const lookups=[];
const finish=async status=>{await env.DB.prepare('UPDATE ask_log SET a=?,lookups=?,status=? WHERE id=?').bind(answer,JSON.stringify(lookups),status,row.id).run()};
ctx.waitUntil((async()=>{const beat=setInterval(()=>raw(': ping\n\n'),15000);
try{await send('ask',{left});
await llm.run({url:llm.url,key:llm.key,model:llm.model,system:SYSTEM(r),messages:msgs,tools:TOOLS,terminal:new Set(['suggest_followups']),signal:ac.signal,maxSteps:5,maxTokens:900,
runTool:makeTools(env,(e,d)=>{if(e==='chips')send('chips',d)}),onText:t=>{answer+=t;send('text',{t})},
onStatus:n=>{const l=LABELS[n]||'Working';if(n!=='suggest_followups'){if(!lookups.includes(l))lookups.push(l);send('status',{label:l})}}});
await finish(answer.trim()?'done':'failed');await send('done',{left:answer.trim()?left:left===null?null:left+1})}
catch(e){const stopped=ac.signal.aborted;if(!stopped)console.error('ask failed',e);
try{await finish(answer.trim()?'done':'failed')}catch(x){console.error('could not save the answer',x)}
if(!stopped)try{await send('error',{message:String(e.message||e).slice(0,240),left:answer.trim()?left:left===null?null:left+1})}catch{}}
finally{clearInterval(beat);try{await w.close()}catch{}}})());
return new Response(readable,{headers:{'content-type':'text/event-stream; charset=utf-8','cache-control':'no-store','x-accel-buffering':'no'}})}
