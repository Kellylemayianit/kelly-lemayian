import {set} from './store.js';
import {THESIS_SAMPLE} from '../data/sample.js';
const KEY='rd-key',ls=(f,d)=>{try{return f()}catch{return d}};
export const hasKey=()=>ls(()=>!!localStorage.getItem(KEY),false);
export const setKey=k=>ls(()=>localStorage.setItem(KEY,k));
export const clearKey=()=>ls(()=>localStorage.removeItem(KEY));
const hdr=()=>hasKey()?{'x-rd-key':ls(()=>localStorage.getItem(KEY),'')}:{};
const E=(m,f)=>Object.assign(new Error(m),f);
// A 401 means "who are you?". A client's session ending goes back to the sign-in page; the owner's pasted key goes to the key box.
function lost(){const k=ls(()=>localStorage.getItem(KEY),'')||'';
if(!k||k.startsWith('rs_')){clearKey();set({me:null,auth:{mode:'login',note:k?'Your session ended. Please sign in again.':''}})}else set({keyDlg:true})}
async function call(path,o={}){let r;
try{r=await fetch(path,{...o,signal:o.signal||AbortSignal.timeout(25000),headers:{'content-type':'application/json',...hdr(),...o.headers}})}catch(e){if(e.name==='AbortError')throw e;throw E('offline',{offline:true})}
if(!(r.headers.get('content-type')||'').includes('json'))throw E('offline',{offline:true});
const b=await r.json().catch(()=>({}));
if(r.status===401){lost();throw E('locked',{locked:true})}
if(r.status===403)throw E(b.error||'You do not have access to that.',{forbidden:true});
if(!r.ok)throw E(b.error||`Request failed (${r.status})`,{});return b}
const post=(p,b,method='POST')=>call(p,{method,body:b===undefined?undefined:JSON.stringify(b)});
export async function ping(){try{return await call('/api/health')}catch{return null}}
export const me=async()=>{try{return await call('/api/me')}catch(e){if(e.locked)return null;throw e}};
// ---- chats (owner) ----
export const chats=async()=>{try{return(await call('/api/chats')).items}catch{return[]}};
export const getChat=async id=>{try{return await call('/api/chats/'+id)}catch{return null}};
export const delChat=id=>call('/api/chats/'+id,{method:'DELETE'});
// ---- thesis, check-ins, positioning ----
const mapTh=c=>c&&{version:c.version,asset:c.asset,title:c.title,bias:c.bias,windowMin:c.window_min,windowMax:c.window_max,level:c.invalidation||'',startedOn:c.started_on};
export const thesis=async live=>{if(!live)return THESIS_SAMPLE;try{return mapTh((await call('/api/thesis')).current)}catch{return null}};
export async function addThesis(b){const r=await post('/api/thesis',b);return mapTh(r)}
export const checkins=async()=>{try{return(await call('/api/checkins')).items}catch{return[]}};
export const addCheckin=b=>post('/api/checkins',b);
export const exy=async()=>(await call('/api/exy')).items;
export const addExy=b=>post('/api/exy',b);
export const removeExy=d=>call('/api/exy/'+d,{method:'DELETE'});
export const status=()=>call('/api/status');
export const syncCot=()=>call('/api/cot/sync',{method:'POST'});
// Chart ranges are kept for 5 minutes, so flipping between 1M, 3M and 1Y a second time is instant.
const sc=new Map(),TTL=3e5;
export async function series(asset,days,signal){const k=asset+'|'+days,e=sc.get(k);if(e&&Date.now()-e.t<TTL)return e.v;const v=await call(`/api/series?asset=${asset}&days=${days}`,{signal});sc.set(k,{t:Date.now(),v});return v}
export const cachedSeries=(asset,days)=>{const e=sc.get(asset+'|'+days);return e&&Date.now()-e.t<TTL?e.v:null};
export async function search(q,signal){let r;try{r=await fetch('/api/search?q='+encodeURIComponent(q),{signal,headers:hdr()})}catch(e){if(e.name==='AbortError')throw e;return null}
if(!(r.headers.get('content-type')||'').includes('json')||!r.ok)return null;return r.json()}
// ---- reports and requests ----
export const reports=async()=>(await call('/api/reports')).items;
export const report=(id,signal)=>call('/api/reports/'+id,{signal});
export const myRequests=async()=>(await call('/api/requests')).items;
export const askAsset=b=>post('/api/requests',b);
export const cancelRequest=id=>call('/api/requests/'+id,{method:'DELETE'});
// ---- owner admin ----
export const sendReport=b=>post('/api/reports',b);
export const sentReports=async()=>(await call('/api/admin/reports')).items;
export const delReport=id=>call('/api/reports/'+id,{method:'DELETE'});
export const clients=async()=>(await call('/api/admin/users')).items;
export const addClient=name=>post('/api/admin/users',{name});
export const patchClient=(id,b)=>post('/api/admin/users/'+id,b,'PATCH');
export const requests=async()=>(await call('/api/admin/requests')).items;
export const patchRequest=(id,status)=>post('/api/admin/requests/'+id,{status},'PATCH');
// Streams one chat turn. Server-sent events: chat, text, status, panel, chips, error, done. Lines starting with ":" are heartbeats.
export const stream=(body,on,signal)=>sse('/api/chat',body,on,signal);
export const askStream=(id,q,on,signal)=>sse(`/api/reports/${id}/ask`,{q},on,signal);
export const askHistory=(id,signal)=>call(`/api/reports/${id}/ask`,{signal});
// ---- sign-in: these talk to the server without a stored key, and never open the key box ----
const plain=async(path,o={})=>{let r;try{r=await fetch(path,{...o,signal:AbortSignal.timeout(25000),headers:{'content-type':'application/json',...o.headers}})}catch{throw E('Could not reach the server.',{offline:true})}
const b=await r.json().catch(()=>({}));if(!r.ok)throw E(b.error||`Request failed (${r.status})`,{status:r.status});return b};
export const authCode=()=>plain('/api/auth/code');
export const inviteInfo=key=>plain('/api/auth/invite',{headers:{'x-rd-key':key}});
export const setupAccount=(key,b)=>plain('/api/auth/setup',{method:'POST',headers:{'x-rd-key':key},body:JSON.stringify(b)});
export const login=b=>plain('/api/auth/login',{method:'POST',body:JSON.stringify(b)});
export const logout=()=>hasKey()?call('/api/auth/logout',{method:'POST'}).catch(()=>{}):Promise.resolve();
async function sse(path,body,on,signal){let r;try{r=await fetch(path,{method:'POST',signal,headers:{'content-type':'application/json',...hdr()},body:JSON.stringify(body)})}catch(e){if(e.name==='AbortError')throw e;throw E('Could not reach the server.',{offline:true})}
if(r.status===401){lost();throw E('locked',{locked:true})}
if(!(r.headers.get('content-type')||'').includes('event-stream')){const b=await r.json().catch(()=>({}));throw E(b.error||`The server answered ${r.status}.`,{})}
const rd=r.body.getReader(),dec=new TextDecoder();let buf='';
for(;;){const{value,done}=await rd.read();if(done)break;buf+=dec.decode(value,{stream:true});let i;
while((i=buf.indexOf('\n\n'))>=0){const raw=buf.slice(0,i);buf=buf.slice(i+2);const ev=(raw.match(/^event: (.*)$/m)||[])[1],d=(raw.match(/^data: (.*)$/m)||[])[1];if(!ev||d==null)continue;let data;try{data=JSON.parse(d)}catch{continue}on[ev]&&on[ev](data)}}}
