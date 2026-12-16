// Owner-only: manage clients. A client's key is shown once, when it is created or reset.
import {json,err,body} from '../http.js';import {newKey,sha256} from '../auth.js';
export const clean=(v,n)=>String(v??'').replace(/\s+/g,' ').trim().slice(0,n);
const MAX_CLIENTS=200;
export async function list(req,env){const{results}=await env.DB.prepare(`SELECT u.id,u.name,u.email,(u.pass_hash IS NOT NULL) AS has_password,u.role,u.disabled,u.created_at,u.last_seen,
(SELECT COUNT(*) FROM asset_requests a WHERE a.user_id=u.id AND a.status IN ('open','working')) AS open_requests
FROM users u ORDER BY (u.role='owner') DESC, u.id`).all();return json({items:results})}
export async function create(req,env){const b=await body(req),name=clean(b?.name,60);if(name.length<2)return err(400,'Give the client a name of 2 to 60 characters.');
const n=(await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role='client'").first()).n;if(n>=MAX_CLIENTS)return err(400,`You already have ${MAX_CLIENTS} clients.`);
const key=newKey(),row=await env.DB.prepare("INSERT INTO users(name,role,key_hash) VALUES(?,'client',?) RETURNING id,name,role,created_at").bind(name,await sha256(key)).first();
return json({...row,disabled:0,key},201)}
export async function patch(req,env,m){const id=+m[1],b=await body(req);if(!b)return err(400,'Send JSON.');
const u=await env.DB.prepare('SELECT id,name,role,disabled FROM users WHERE id=?').bind(id).first();if(!u)return err(404,'No such person.');
let name=u.name,disabled=u.disabled,key;
if(b.name!==undefined){name=clean(b.name,60);if(name.length<2)return err(400,'Name must be 2 to 60 characters.')}
if(b.disabled!==undefined){if(u.role==='owner'&&b.disabled)return err(400,'You cannot disable the owner.');disabled=b.disabled?1:0}
if(b.rotate){if(u.role==='owner')return err(400,'The owner key is the WRITE_KEY secret. Change it in GitHub.');key=newKey()}
if(key){await env.DB.prepare('UPDATE users SET name=?,disabled=?,key_hash=?,pass_hash=NULL,fails=0,locked_until=NULL WHERE id=?').bind(name,disabled,await sha256(key),id).run();await env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(id).run()}
else await env.DB.prepare('UPDATE users SET name=?,disabled=? WHERE id=?').bind(name,disabled,id).run();
return json({id,name,role:u.role,disabled,...(key?{key}:{})})}
