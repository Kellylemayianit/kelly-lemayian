// Client sign-in. The owner's invite link sets a password once; after that people sign in with email, password and the on-page code.
import {json,err,body,now} from '../http.js';import {authInvite,hashPassword,checkPassword,newSession,newCode,checkCode,hasSecret,sha256} from '../auth.js';
const EMAIL=/^[^\s@]{1,64}@[^\s@]{1,80}\.[^\s@]{2,}$/,BAD='Email, password or code is not right.',MAX_FAILS=5,LOCK_MIN=10;
const down=env=>hasSecret(env)?null:err(503,'WRITE_KEY is not set on the Worker yet.');
export async function code(req,env){return down(env)||json(await newCode(env))}
// The invite page asks who the link belongs to, so it can greet them.
export async function invite(req,env,m,ctx,u){return json({name:u.name})}
export async function setup(req,env,m,ctx,u){const b=await body(req);if(!b)return err(400,'Send JSON.');if(down(env))return down(env);
if(!await checkCode(env,b.code,b.exp,b.sig))return err(400,'The code is wrong or has run out. Type the new one.');
const email=String(b.email||'').trim().toLowerCase(),pw=String(b.password||'');
if(email.length>120||!EMAIL.test(email))return err(400,'Enter a valid email address.');
if(pw.length<10||pw.length>128)return err(400,'Choose a password of 10 to 128 characters.');
if(pw.toLowerCase().includes(email.split('@')[0])&&email.split('@')[0].length>=4)return err(400,'Do not put your email name inside your password.');
if(await env.DB.prepare('SELECT id FROM users WHERE email=? AND id<>?').bind(email,u.id).first())return err(409,'That email is already in use. Ask your analyst for help.');
const ph=await hashPassword(pw,env);
// the key hash is cleared in the same statement, so the invite link works exactly once
const r=await env.DB.prepare("UPDATE users SET email=?,pass_hash=?,key_hash=NULL,fails=0,locked_until=NULL WHERE id=? AND pass_hash IS NULL RETURNING id").bind(email,ph,u.id).first();
if(!r)return err(409,'This link was already used. Sign in instead.');
return json({token:await newSession(env,u.id),me:{id:u.id,name:u.name,role:'client'}},201)}
export async function login(req,env){const b=await body(req);if(!b)return err(400,'Send JSON.');if(down(env))return down(env);
if(!await checkCode(env,b.code,b.exp,b.sig))return err(400,'The code is wrong or has run out. Type the new one.');
const email=String(b.email||'').trim().toLowerCase(),pw=String(b.password||'');if(!email||!pw||pw.length>128)return err(401,BAD);
const u=await env.DB.prepare("SELECT id,name,role,pass_hash,fails,locked_until,disabled FROM users WHERE email=? AND role='client'").bind(email).first();
if(!u||!u.pass_hash||u.disabled)return err(401,BAD);
if(u.locked_until&&u.locked_until>now())return err(429,'Too many wrong tries. Wait about 10 minutes and try again.');
if(!await checkPassword(pw,u.pass_hash)){const f=u.fails+1;
if(f>=MAX_FAILS)await env.DB.prepare('UPDATE users SET fails=0,locked_until=? WHERE id=?').bind(new Date(Date.now()+LOCK_MIN*6e4).toISOString().replace(/\.\d+Z$/,'Z'),u.id).run();
else await env.DB.prepare('UPDATE users SET fails=? WHERE id=?').bind(f,u.id).run();return err(401,BAD)}
await env.DB.prepare('UPDATE users SET fails=0,locked_until=NULL WHERE id=?').bind(u.id).run();
return json({token:await newSession(env,u.id),me:{id:u.id,name:u.name,role:'client'}})}
export async function logout(req,env){const k=req.headers.get('x-rd-key')||'';if(k.startsWith('rs_'))await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha256(k)).run();return json({ok:true})}
