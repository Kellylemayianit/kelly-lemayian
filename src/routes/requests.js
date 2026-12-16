// Clients ask for a DeFi chain or protocol to be analysed. The name is checked against the real DefiLlama index, so the queue only holds real things.
import {json,err,body,now} from '../http.js';import {index} from './search.js';import {clean} from './users.js';
const MAX_WAITING=10,MAX_PER_DAY=10,COLS='id,kind,name,slug,note,status,report_id,created_at,updated_at';
export async function create(req,env,m,ctx,u){const b=await body(req);if(!b)return err(400,'Send JSON.');
const kind=b.kind==='chain'?'chain':b.kind==='protocol'?'protocol':null,name=clean(b.name,80),note=clean(b.note,500);
if(!kind||name.length<2)return err(400,'Choose a chain or protocol from the search results.');
const waiting=(await env.DB.prepare("SELECT COUNT(*) AS n FROM asset_requests WHERE user_id=? AND status IN ('open','working')").bind(u.id).first()).n;
if(waiting>=MAX_WAITING)return err(429,`You already have ${MAX_WAITING} requests waiting. Wait for a report before asking for more.`);
const since=new Date(Date.now()-864e5).toISOString().replace(/\.\d+Z$/,'Z'),today=(await env.DB.prepare('SELECT COUNT(*) AS n FROM asset_requests WHERE user_id=? AND created_at>?').bind(u.id,since).first()).n;
if(today>=MAX_PER_DAY)return err(429,'That is the limit for today. Try again tomorrow.');
let I;try{I=await index()}catch{return err(502,'DefiLlama is not answering. Try again in a minute.')}
const low=name.toLowerCase(),slug=clean(b.slug,80).toLowerCase();
const hit=kind==='chain'?I.chains.find(c=>c.n.toLowerCase()===low):I.protocols.find(p=>(slug&&p.s.toLowerCase()===slug)||p.n.toLowerCase()===low);
if(!hit)return err(404,'We could not find that on DefiLlama. Pick one from the search results.');
const dup=await env.DB.prepare("SELECT id FROM asset_requests WHERE user_id=? AND kind=? AND lower(name)=? AND status IN ('open','working')").bind(u.id,kind,hit.n.toLowerCase()).first();
if(dup)return err(409,'You already asked for this one. It is in your list.');
const row=await env.DB.prepare(`INSERT INTO asset_requests(user_id,kind,name,slug,note) VALUES(?,?,?,?,?) RETURNING ${COLS}`).bind(u.id,kind,hit.n,hit.s||'',note).first();return json(row,201)}
export async function mine(req,env,m,ctx,u){const{results}=await env.DB.prepare(`SELECT ${COLS} FROM asset_requests WHERE user_id=? ORDER BY id DESC LIMIT 50`).bind(u.id).all();return json({items:results})}
export async function cancel(req,env,m,ctx,u){const row=await env.DB.prepare("UPDATE asset_requests SET status='cancelled',updated_at=? WHERE id=? AND user_id=? AND status='open' RETURNING id").bind(now(),+m[1],u.id).first();
return row?json({ok:true}):err(404,'That request is not open any more.')}
// Owner side
export async function adminList(req,env){const{results}=await env.DB.prepare(`SELECT a.id,a.user_id,u.name AS client,a.kind,a.name,a.slug,a.note,a.status,a.report_id,a.created_at,a.updated_at
FROM asset_requests a JOIN users u ON u.id=a.user_id ORDER BY (a.status IN ('open','working')) DESC, a.id DESC LIMIT 100`).all();return json({items:results})}
export async function adminPatch(req,env,m){const b=await body(req),st=b?.status;if(!['open','working','declined'].includes(st))return err(400,'Status must be open, working or declined.');
const row=await env.DB.prepare(`UPDATE asset_requests SET status=?,updated_at=? WHERE id=? AND status IN ('open','working','declined') RETURNING ${COLS}`).bind(st,now(),+m[1]).first();return row?json(row):err(404,'No such open request.')}
