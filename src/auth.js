// Two kinds of keys, one header (x-rd-key):
//  - the owner signs in with the WRITE_KEY secret and is always user 1
//  - every client has a personal key; only its SHA-256 hash is stored, so a database leak does not leak keys
// Client keys are long random strings, so a fast hash is enough. Disabling a client takes effect on their next request.
import {now} from './http.js';
const enc=new TextEncoder();
export const sha256=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s)))].map(b=>b.toString(16).padStart(2,'0')).join('');
export function newKey(){const b=crypto.getRandomValues(new Uint8Array(24));return 'rk_'+btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
export function same(a,b){if(!b||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}
// Returns {id,name,role} or null.
export async function authenticate(req,env){const k=req.headers.get('x-rd-key')||'';if(!k||k.length>200)return null;
if(env.WRITE_KEY&&same(k,env.WRITE_KEY)){const o=await env.DB.prepare('SELECT id,name,role FROM users WHERE id=1').first();return o||{id:1,name:'Owner',role:'owner'}}
if(k.length<20)return null;
if(k.startsWith('rs_'))return await env.DB.prepare('SELECT u.id,u.name,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.disabled=0').bind(await sha256(k),now()).first()||null;
// an invite key stops working for the API once its owner has chosen a password (the key hash is cleared then)
return await env.DB.prepare("SELECT id,name,role FROM users WHERE key_hash=? AND disabled=0 AND role='client' AND pass_hash IS NULL").bind(await sha256(k)).first()||null}
// The invite link's key, accepted only by the two set-up routes.
export async function authInvite(req,env){const k=req.headers.get('x-rd-key')||'';if(k.length<20||k.length>200||k.startsWith('rs_'))return null;
return await env.DB.prepare("SELECT id,name,role FROM users WHERE key_hash=? AND disabled=0 AND role='client'").bind(await sha256(k)).first()||null}
// ---- passwords: PBKDF2-SHA256 through the platform's native crypto. Workers allows at most 100000 iterations. ----
const b64=u=>btoa(String.fromCharCode(...u)),unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
// Default 30000 (about 5 ms of CPU) so a sign-in fits the free plan's 10 ms limit. On a paid plan set PBKDF2_ITERATIONS=100000 (the most Workers allows). Old hashes keep working because the count is stored with each hash.
const iters=env=>Math.min(100000,Math.max(1000,+env.PBKDF2_ITERATIONS||30000));
async function pbkdf2(pw,salt,iterations){const k=await crypto.subtle.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveBits']);return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations},k,256))}
export async function hashPassword(pw,env){const n=iters(env),salt=crypto.getRandomValues(new Uint8Array(16));return `${n}$${b64(salt)}$${b64(await pbkdf2(pw,salt,n))}`}
export async function checkPassword(pw,stored){const[n,s,h]=String(stored||'').split('$');if(!h||!(+n>0))return false;return same(b64(await pbkdf2(pw,unb64(s),+n)),h)}
// ---- sessions: 30 days, stored only as a hash ----
export async function newSession(env,userId){const t=newKey().replace(/^rk_/,'rs_'),exp=new Date(Date.now()+30*864e5).toISOString().replace(/\.\d+Z$/,'Z');
await env.DB.prepare('DELETE FROM sessions WHERE user_id=? AND expires_at<?').bind(userId,now()).run();
await env.DB.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').bind(await sha256(t),userId,exp).run();return t}
// ---- the on-page code: a few digits drawn as a picture, valid for 45 seconds ----
// Nothing is stored and nothing leaves the Worker. The server signs "code.expiry"; the page sends the code you typed back with the signature.
// This is a speed bump for scripts, not a second factor: someone who can read the picture can use it inside its 45 seconds.
export const CODE_SECONDS=45;
export const hasSecret=env=>!!(env.CODE_SECRET||env.WRITE_KEY);
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
async function sign(env,msg){const k=await crypto.subtle.importKey('raw',enc.encode('code:'+(env.CODE_SECRET||env.WRITE_KEY||'')),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',k,enc.encode(msg)))}
const SEG={0:'abcdef',1:'bc',2:'abdeg',3:'abcdg',4:'bcfg',5:'acdfg',6:'acdefg',7:'abc',8:'abcdefg',9:'abcdfg'},W=15,Hh=28;
const LINE={a:[0,0,W,0],b:[W,0,W,Hh/2],c:[W,Hh/2,W,Hh],d:[0,Hh,W,Hh],e:[0,Hh/2,0,Hh],f:[0,0,0,Hh/2],g:[0,Hh/2,W,Hh/2]};
const rnd=n=>crypto.getRandomValues(new Uint32Array(1))[0]/2**32*n;
function picture(code){let g='';const j=()=>(rnd(1.6)-.8).toFixed(1);
[...code].forEach((c,i)=>{const x=12+i*24+rnd(3),y=12+rnd(6),a=(rnd(16)-8).toFixed(0);let p='';for(const s of SEG[c]){const[x1,y1,x2,y2]=LINE[s];p+=`M${(x1+ +j()).toFixed(1)} ${(y1+ +j()).toFixed(1)}L${(x2+ +j()).toFixed(1)} ${(y2+ +j()).toFixed(1)}`}
g+=`<path transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(${a})" d="${p}" stroke-width="3.4" stroke-linecap="round"/>`});
for(let i=0;i<5;i++)g+=`<path d="M${rnd(12).toFixed(0)} ${(6+rnd(44)).toFixed(0)}Q${(50+rnd(60)).toFixed(0)} ${rnd(56).toFixed(0)} ${(148+rnd(12)).toFixed(0)} ${(6+rnd(44)).toFixed(0)}" stroke-width="1.2" stroke-opacity=".4"/>`;
return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 56" fill="none" stroke="currentColor" role="img" aria-label="Security code picture">${g}</svg>`}
export async function newCode(env){const code=Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>b%10).join(''),exp=Date.now()+CODE_SECONDS*1000;
return{svg:picture(code),exp,sig:await sign(env,code+'.'+exp),seconds:CODE_SECONDS}}
export async function checkCode(env,code,exp,sig){code=String(code||'').replace(/\s/g,'');exp=+exp;
if(!/^\d{6}$/.test(code)||!Number.isFinite(exp)||exp<Date.now()||exp>Date.now()+(CODE_SECONDS+5)*1000)return false;return same(await sign(env,code+'.'+exp),String(sig||''))}
