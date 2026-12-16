// Reports: the owner writes them, clients read the ones addressed to them (or to everyone). Opening a report marks it read.
import {json,err,body,now} from '../http.js';import {clean} from './users.js';
const MAX_BODY=20000,MAX_EXTRAS=150000;
const ACCESS='r.audience=\'all\' OR rr.user_id IS NOT NULL';
export async function list(req,env,m,ctx,u){
if(u.role==='owner')return adminList(req,env);
const{results}=await env.DB.prepare(`SELECT r.id,r.title,r.market,r.created_at,CASE WHEN r.summary<>'' THEN r.summary ELSE substr(r.body,1,160) END AS preview,(rr.read_at IS NULL) AS unread
FROM reports r LEFT JOIN report_recipients rr ON rr.report_id=r.id AND rr.user_id=? WHERE ${ACCESS} ORDER BY r.id DESC LIMIT 100`).bind(u.id).all();
return json({items:results.map(r=>({...r,unread:!!r.unread}))})}
export async function get(req,env,m,ctx,u){const id=+m[1];
const r=await env.DB.prepare(`SELECT r.id,r.title,r.body,r.summary,r.market,r.extras,r.created_at FROM reports r LEFT JOIN report_recipients rr ON rr.report_id=r.id AND rr.user_id=? WHERE r.id=? AND (${ACCESS})`).bind(u.id,id).first();
if(!r)return err(404,'No such report.');
if(u.role==='client')await env.DB.prepare('INSERT INTO report_recipients(report_id,user_id,read_at) VALUES(?,?,?) ON CONFLICT(report_id,user_id) DO UPDATE SET read_at=COALESCE(report_recipients.read_at,excluded.read_at)').bind(id,u.id,now()).run();
let x={};try{x=JSON.parse(r.extras||'{}')}catch{}
return json({id:r.id,title:r.title,body:r.body,summary:r.summary,market:r.market,created_at:r.created_at,panels:x.panels||[]})}
// ---- owner ----
export async function adminList(req,env){const{results}=await env.DB.prepare(`SELECT r.id,r.title,r.market,r.audience,r.created_at,
(SELECT COUNT(*) FROM report_recipients WHERE report_id=r.id AND read_at IS NOT NULL) AS reads,
(SELECT COUNT(*) FROM report_recipients WHERE report_id=r.id) AS targeted
FROM reports r ORDER BY r.id DESC LIMIT 100`).all();return json({items:results})}
export async function send(req,env){const b=await body(req);if(!b)return err(400,'Send JSON.');
const title=clean(b.title,120),text=String(b.body??'').trim();
if(title.length<3)return err(400,'Give the report a title of 3 to 120 characters.');if(!text||text.length>MAX_BODY)return err(400,`The report needs 1 to ${MAX_BODY} characters of text.`);
let panels=[];if(b.panels!==undefined){if(!Array.isArray(b.panels)||b.panels.length>4||b.panels.some(p=>!p||!['chart','table'].includes(p.type)))return err(400,'Panels must be up to 4 charts or tables.');panels=b.panels}
const extras=JSON.stringify({panels});if(extras.length>MAX_EXTRAS)return err(400,'The charts and tables are too large to attach.');
const market=b.market==='crypto'?'crypto':'fx',summary=clean(b.summary,300),audience=b.audience==='some'?'some':'all';let ids=new Set();
let reqRow=null;if(b.request_id!==undefined&&b.request_id!==null){reqRow=await env.DB.prepare("SELECT id,user_id FROM asset_requests WHERE id=? AND status IN ('open','working')").bind(+b.request_id).first();if(!reqRow)return err(404,'That request is not waiting any more.');ids.add(reqRow.user_id)}
if(audience==='some'){for(const v of Array.isArray(b.recipients)?b.recipients:[])if(Number.isInteger(v))ids.add(v);
if(ids.size){const{results}=await env.DB.prepare(`SELECT id FROM users WHERE role='client' AND disabled=0 AND id IN (${[...ids].map(()=>'?').join(',')})`).bind(...ids).all();ids=new Set(results.map(x=>x.id))}
if(!ids.size)return err(400,'Choose at least one client, or send to everyone.')}
const row=await env.DB.prepare('INSERT INTO reports(title,body,extras,audience,market,summary) VALUES(?,?,?,?,?,?) RETURNING id,title,market,audience,created_at').bind(title,text,extras,audience,market,summary).first();
const ins=env.DB.prepare('INSERT INTO report_recipients(report_id,user_id) VALUES(?,?) ON CONFLICT DO NOTHING');
if(ids.size)await env.DB.batch([...ids].map(uid=>ins.bind(row.id,uid)));
if(reqRow)await env.DB.prepare("UPDATE asset_requests SET status='delivered',report_id=?,updated_at=? WHERE id=?").bind(row.id,now(),reqRow.id).run();
return json({...row,delivered_to:audience==='all'?'everyone':ids.size},201)}
export async function remove(req,env,m){const id=+m[1];
await env.DB.prepare("UPDATE asset_requests SET status='working',report_id=NULL,updated_at=? WHERE report_id=?").bind(now(),id).run();
await env.DB.prepare('DELETE FROM report_recipients WHERE report_id=?').bind(id).run();await env.DB.prepare('DELETE FROM reports WHERE id=?').bind(id).run();return json({ok:true})}
