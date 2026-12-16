import {json} from '../http.js';import * as market from './market.js';import {index} from './search.js';import {series,summary} from '../data/prices.js';import {selectLlm,NO_KEY} from '../llm/index.js';
const call=async f=>{const r=await f();const b=await r.json();if(!r.ok)throw new Error(b.error||('HTTP '+r.status));return b};
export async function status(req,env){
const t=async(name,used,fn)=>{const s=Date.now();try{return{name,used,ok:true,detail:await fn(),ms:Date.now()-s}}catch(e){return{name,used,ok:false,detail:String(e.message||e).slice(0,200),ms:Date.now()-s}}};
const checks=await Promise.all([
t('Database (D1)','Check-ins, theses, EXY rows',async()=>{const r=await env.DB.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table'").first();return `${r.n} tables ready`}),
t('DefiLlama: networks and stablecoins','Money flow, Networks, Compare, Home',async()=>{const d=await call(()=>market.flow());return `${d.nets.length} networks, stablecoins $${d.stable.now}B`}),
t('DefiLlama: yields','Yields and stablecoins',async()=>{const d=await call(()=>market.yields());return `${d.items.length} pools`}),
t('CFTC positioning (stored)','Big-trader bets, Dollar and euro, Home',async()=>{const r=await env.DB.prepare('SELECT COUNT(*) AS n, MAX(report_date) AS d FROM cot_snapshots').first();if(!r.n)throw new Error('No rows yet. Press "Sync positioning now" on this page.');return `${r.n} rows, latest report ${r.d}`}),
t('DefiLlama: search index','Search box, Chain and Protocol pages',async()=>{const I=await index();return `${I.protocols.length} protocols, ${I.chains.length} chains`}),
t('Prices: EUR/USD and dollar index (Frankfurter)','Charts and answers about EUR/USD and DXY',async()=>{const a=summary(await series('EURUSD',10)),b=summary(await series('DXY',10));return `EUR/USD ${a.latest}, DXY ${b.latest}, as of ${a.as_of}`}),
t('Prices: BTC, ETH, SOL (DefiLlama coins)','Charts and answers about BTC, ETH, SOL',async()=>{const a=summary(await series('BTC',10));return `BTC/USD ${a.latest}, as of ${a.as_of}`}),
t('AI assistant (NVIDIA)','The chat',async()=>{const l=selectLlm(env);if(!l)throw new Error(NO_KEY);
const r=await fetch(l.url.replace(/\/$/,'')+'/models',{headers:{authorization:'Bearer '+l.key},signal:AbortSignal.timeout(9000)});if(r.status===401||r.status===403)throw new Error('NVIDIA rejected the API key.');if(!r.ok)throw new Error('NVIDIA answered '+r.status);
const ids=((await r.json()).data||[]).map(x=>x.id);if(ids.length&&!ids.includes(l.model))throw new Error(`Model "${l.model}" is not in your catalog. Similar: ${ids.filter(x=>/nemotron|llama-3\.3|qwen3|gpt-oss/.test(x)).slice(0,6).join(', ')||'none found'}. Change NVIDIA_MODEL in wrangler.jsonc.`);
return `NVIDIA, ${l.model}, ${ids.length} models visible`})]);
const{results}=await env.DB.prepare('SELECT job,ok,detail,at FROM sync_log ORDER BY id DESC LIMIT 5').all();
return json({checks,syncs:results,time:new Date().toISOString()})}