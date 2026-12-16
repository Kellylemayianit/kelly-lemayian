// Local preview: the real Worker and the real site, with an in-memory database and a pretend market and AI.
// node --experimental-sqlite test/dev.mjs   then open http://localhost:8787   (owner key: owner-secret-key)
import {DatabaseSync} from 'node:sqlite';import {readFileSync,readdirSync,existsSync,statSync} from 'node:fs';import {createServer} from 'node:http';import {extname,join} from 'node:path';import worker from '../src/index.js';import {sha256,hashPassword} from '../src/auth.js';
export let lastCode='';{const g=crypto.getRandomValues.bind(crypto);Object.defineProperty(crypto,'getRandomValues',{configurable:true,value:a=>{const r=g(a);if(a instanceof Uint8Array&&a.length===6)lastCode=[...a].map(b=>b%10).join('');return r}})}
const PORT=+process.env.PORT||8787,ROOT=new URL('../public/',import.meta.url).pathname,SLOW=+process.env.SLOW||25;
const db=new DatabaseSync(':memory:');for(const f of readdirSync(new URL('../migrations/',import.meta.url)).sort())db.exec(readFileSync(new URL('../migrations/'+f,import.meta.url),'utf8'));
const stmt=(sql,a=[])=>({bind:(...x)=>stmt(sql,x),all:async()=>({results:db.prepare(sql).all(...a)}),first:async()=>db.prepare(sql).get(...a)??null,run:async()=>{db.prepare(sql).run(...a);return{success:true}}});
const DB={prepare:s=>stmt(s),batch:async xs=>{for(const x of xs)await x.run()}};
// ---- seed ----
const ANN='rk_ann_demo_key_0123456789abcdef',BOB='rk_bob_demo_key_0123456789abcdef';
// Ann has already set her password (ann@example.com / ann-demo-password); Bob still has his invite link.
db.prepare("INSERT INTO users(name,role,email,pass_hash,last_seen) VALUES('Ann Wanjiru','client','ann@example.com',?,?)").run(await hashPassword('ann-demo-password',{PBKDF2_ITERATIONS:2000}),new Date(Date.now()-36e5).toISOString());
db.prepare("INSERT INTO users(name,role,key_hash) VALUES('Bob Otieno','client',?)").run(await sha256(BOB));
const day=n=>new Date(Date.now()-n*864e5).toISOString().slice(0,10);
db.prepare("INSERT INTO theses(version,asset,title,bias,window_min,window_max,invalidation,started_on) VALUES(1,'EURUSD','Dollar weakens, EUR/USD higher','Up',45,90,'1.0700',?)").run(day(22));
db.prepare("INSERT INTO checkins(label,status,note) VALUES('Dec 1','Stronger','Leveraged funds trimmed dollar longs for a third week.')").run();
db.prepare("INSERT INTO checkins(label,status,note) VALUES('Dec 8','Unchanged','Range held. Waiting on the next CFTC report.')").run();
db.prepare("INSERT INTO reports(title,body,extras,audience) VALUES(?,?,?,'all')").run('Weekly view: dollar softening',"The dollar index slipped ▼ 0.6% this week while leveraged funds kept trimming longs.\n\n- EUR/USD held above the level that would prove me wrong\n- Positioning is the main support for the view\n\n**What I am watching:** the next CFTC report on Friday.\n\nSources: CFTC, ECB reference rates.",JSON.stringify({panels:[{type:'table',title:'Week at a glance',columns:['','EUR/USD','DXY'],rows:[['Latest','1.0932','103.4'],['7-day change','▲ 0.4%','▼ 0.6%']],note:'Sample numbers.'}]}));
db.prepare("INSERT INTO reports(title,body,extras,audience) VALUES(?,?,?,'some')").run('Raydium, a closer look','Raydium TVL is up ▲ 4.1% over seven days, mostly from one pool. I would treat the yield as temporary.\n\nSources: DefiLlama.','{}');
db.prepare("INSERT INTO report_recipients(report_id,user_id) VALUES(2,2)").run();
db.prepare("UPDATE reports SET market='crypto',summary='Most of the headline yield is paid in reward tokens, so expect it to fall.' WHERE id=2").run();
db.prepare("UPDATE reports SET summary='The dollar is softening and funds are still trimming longs.' WHERE id=1").run();
db.prepare("INSERT INTO asset_requests(user_id,kind,name,slug,note) VALUES(2,'protocol','Lido','lido','Is the staking yield safe?')").run();
db.prepare("INSERT INTO asset_requests(user_id,kind,name,slug,note,status,report_id) VALUES(2,'protocol','Raydium','raydium','','delivered',2)").run();
db.prepare("INSERT INTO asset_requests(user_id,kind,name,slug,note) VALUES(3,'chain','Solana','','Thinking of moving funds here')").run();
// a long chat (30 messages) and a short one, for checking speed and chat switching
db.prepare("INSERT INTO chats(id,title,mode,user_id) VALUES(1,'LONG chat about the dollar','fx',1)").run();
for(let i=0;i<15;i++){db.prepare("INSERT INTO chat_messages(chat_id,role,text) VALUES(1,'user',?)").run('Question '+i+' about positioning');db.prepare("INSERT INTO chat_messages(chat_id,role,text) VALUES(1,'assistant',?)").run('Answer '+i+': the dollar index is ▼ 0.6% and leveraged funds are **net short**.\n\n- point one\n- point two\n\nSources: CFTC.')}
db.prepare("INSERT INTO chats(id,title,mode,user_id) VALUES(2,'SECOND short chat','fx',1)").run();db.prepare("INSERT INTO chat_messages(chat_id,role,text) VALUES(2,'user','hello second')").run();db.prepare("INSERT INTO chat_messages(chat_id,role,text) VALUES(2,'assistant','This is the SECOND chat.')").run();
// ---- pretend internet ----
const ok=b=>new Response(JSON.stringify(b),{status:200,headers:{'content-type':'application/json'}});
const enc=new TextEncoder(),sse=(d)=>enc.encode('data: '+JSON.stringify(d)+'\n\n'),dl=(d,f)=>({choices:[{index:0,delta:d,finish_reason:f||null}]});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export const stats={nvidia:0};
globalThis.fetch=async(u,o={})=>{u=String(u);
if(u.includes('integrate.api.nvidia.com')){if(u.endsWith('/models'))return ok({data:[{id:'nvidia/nemotron-3-ultra-550b-a55b'}]});stats.nvidia++;const b=JSON.parse(o.body),user=[...b.messages].reverse().find(m=>m.role==='user')?.content||'',tools=b.messages.filter(m=>m.role==='tool').length;
const words=('Here is a plain-language read on that. The dollar index is ▼ 0.6% this week and leveraged funds are still net short, which supports the view. '.repeat(3)).split(' ');
return new Response(new ReadableStream({async start(c){const stop=()=>o.signal?.aborted;o.signal?.addEventListener('abort',()=>{try{c.error(Object.assign(new Error('x'),{name:'AbortError'}))}catch{}});
try{if(/look ?up/i.test(user)&&tools===0){c.enqueue(sse(dl({tool_calls:[{index:0,id:'s1',function:{name:'search_defi',arguments:'{"query":"ray"}'}}]},'tool_calls')));c.enqueue(enc.encode('data: [DONE]\n\n'));c.close();return}
if(/chart|show/i.test(user)&&tools===0){c.enqueue(sse(dl({tool_calls:[{index:0,id:'t1',function:{name:'show_chart',arguments:'{"asset":"EURUSD","days":90}'}}]},'tool_calls')));c.enqueue(enc.encode('data: [DONE]\n\n'));c.close();return}
for(const w of words){if(stop())return;c.enqueue(sse(dl({content:w+' '})));await sleep(SLOW)}
if(tools<=1)c.enqueue(sse(dl({tool_calls:[{index:0,id:'f1',function:{name:'suggest_followups',arguments:'{"labels":["What would prove me wrong?","Show EUR/USD"]}'}}]},'tool_calls')));
c.enqueue(enc.encode('data: [DONE]\n\n'));c.close()}catch{}}}),{status:200,headers:{'content-type':'text/event-stream'}})}
if(u.endsWith('/protocols'))return ok([['Lido','lido','Liquid Staking',3e10,.5,-1.2],['Raydium','raydium','Dexs',2e9,1,4.1],['Aave','aave','Lending',2.4e10,.2,2.3],['Uniswap','uniswap','Dexs',5e9,.3,1.1],['Solend','solend','Lending',5e8,0,1]].map(([name,slug,category,tvl,c1,c7])=>({name,slug,category,tvl,change_1d:c1,change_7d:c7,change_1m:3,chains:['Ethereum','Solana'],url:'https://x.test',symbol:'-'})));
if(u.endsWith('/v2/chains'))return ok([{name:'Solana',tvl:8e9,tokenSymbol:'SOL'},{name:'Ethereum',tvl:6e10,tokenSymbol:'ETH'},{name:'Base',tvl:4e9,tokenSymbol:'ETH'}]);
if(u.includes('historicalChainTvl'))return ok([...Array(100)].map((_,i)=>({date:1700000000+i*86400,tvl:7e9+i*1e7})));
if(u.includes('coins.llama.fi/chart'))return ok({coins:{'coingecko:bitcoin':{prices:[...Array(30)].map((_,i)=>({timestamp:Math.floor(Date.now()/1000)-(29-i)*86400,price:90000+i*200}))}}});
if(u.includes('frankfurter')){const fx=u.includes('from=EUR');const rates={};const n=u.includes('..')?(+((u.match(/(\d{4}-\d{2}-\d{2})\.\./)||[])[1]?Math.round((Date.now()-new Date(u.match(/(\d{4}-\d{2}-\d{2})\.\./)[1]))/864e5):30)):30;for(let i=0;i<=n;i++){if(i%7>4)continue;const d=new Date(Date.now()-(n-i)*864e5).toISOString().slice(0,10);rates[d]=fx?{USD:+(1.07+i*.0004+Math.sin(i/5)*.01).toFixed(4)}:{EUR:.92,JPY:150,GBP:.79,CAD:1.36,SEK:10.5,CHF:.88}}return ok({rates})}
throw new Error('unmocked '+u)};
// ---- server ----
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const csp=(readFileSync(ROOT+'_headers','utf8').match(/Content-Security-Policy: (.*)/)||[])[1];
const env={DB,WRITE_KEY:'owner-secret-key',NVIDIA_API_KEY:'nvapi-demo',NVIDIA_MODEL:'nvidia/nemotron-3-ultra-550b-a55b',ASSETS:{fetch:async req=>{let p=new URL(req.url).pathname;let f=join(ROOT,p==='/'?'index.html':p);if(!f.startsWith(ROOT)||!existsSync(f)||statSync(f).isDirectory())f=join(ROOT,'index.html');return new Response(readFileSync(f),{headers:{'content-type':MIME[extname(f)]||'application/octet-stream','content-security-policy':csp}})}}};
createServer(async(req,res)=>{try{if(req.url==='/__lastcode'){res.writeHead(200,{'content-type':'text/plain'});res.end(lastCode);return}const chunks=[];for await(const c of req)chunks.push(c);const body=chunks.length?Buffer.concat(chunks):undefined;
const pend=[];const r=await worker.fetch(new Request('http://localhost:'+PORT+req.url,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:body,duplex:'half'}),env,{waitUntil:p=>pend.push(p)});
res.writeHead(r.status,Object.fromEntries(r.headers));if(!r.body){res.end();return}
const rd=r.body.getReader();res.on('close',()=>rd.cancel().catch(()=>{}));for(;;){const{value,done}=await rd.read();if(done)break;if(!res.write(value))await new Promise(k=>res.once('drain',k))}res.end()}catch(e){if(!res.headersSent)res.writeHead(500);res.end(String(e))}}).listen(PORT,()=>console.log(`http://localhost:${PORT}\nowner key: owner-secret-key\nAnn: sign in with ann@example.com / ann-demo-password (the code is printed at /__lastcode in dev)\nBob: http://localhost:${PORT}/#k=${BOB}`));
