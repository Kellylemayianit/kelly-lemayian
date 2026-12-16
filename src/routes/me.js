import {json,now} from '../http.js';
// Who am I, plus the one number the page badge needs. Also records when someone last opened the site (at most every 10 minutes).
export async function me(req,env,m,ctx,u){let extra={};
if(u.role==='client')extra={unread:(await env.DB.prepare("SELECT COUNT(*) AS n FROM reports r LEFT JOIN report_recipients rr ON rr.report_id=r.id AND rr.user_id=? WHERE (r.audience='all' OR rr.user_id IS NOT NULL) AND rr.read_at IS NULL").bind(u.id).first()).n};
else extra={open_requests:(await env.DB.prepare("SELECT COUNT(*) AS n FROM asset_requests WHERE status='open'").first()).n};
const stale=new Date(Date.now()-6e5).toISOString().replace(/\.\d+Z$/,'Z'),p=env.DB.prepare('UPDATE users SET last_seen=? WHERE id=? AND (last_seen IS NULL OR last_seen<?)').bind(now(),u.id,stale).run();
if(ctx&&ctx.waitUntil)ctx.waitUntil(p);else await p;
return json({id:u.id,name:u.name,role:u.role,...extra})}
