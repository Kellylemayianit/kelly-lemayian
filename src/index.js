import {json,err} from './http.js';import {authenticate,authInvite} from './auth.js';import * as au from './routes/auth.js';import * as ask from './routes/ask.js';import {syncCot} from './cftc.js';
import * as checkins from './routes/checkins.js';import * as exy from './routes/exy.js';import * as thesis from './routes/thesis.js';import * as cot from './routes/cot.js';import * as market from './routes/market.js';import {status} from './routes/status.js';import * as ch from './routes/chat.js';import {describeLlm} from './llm/index.js';import * as ser from './routes/series.js';import * as srch from './routes/search.js';
import {me} from './routes/me.js';import * as users from './routes/users.js';import * as reqs from './routes/requests.js';import * as reports from './routes/reports.js';
// [method, path pattern, handler, who may call it]
// 'public' = anyone, 'user' = the owner or any active client, 'owner' = the owner only.
const ROUTES=[
['GET',/^\/api\/health$/,(q,e)=>json({ok:true,time:new Date().toISOString(),ai:describeLlm(e)}),'public'],
['GET',/^\/api\/me$/,me,'user'],
// sign-in: the code and login are public; the invite routes accept only the key from an invite link
['GET',/^\/api\/auth\/code$/,au.code,'public'],['POST',/^\/api\/auth\/login$/,au.login,'public'],['POST',/^\/api\/auth\/logout$/,au.logout,'user'],
['GET',/^\/api\/auth\/invite$/,au.invite,'invite'],['POST',/^\/api\/auth\/setup$/,au.setup,'invite'],
['GET',/^\/api\/reports\/(\d+)\/ask$/,ask.history,'user'],['POST',/^\/api\/reports\/(\d+)\/ask$/,ask.ask,'user'],
// market data: read-only, edge-cached, open to any signed-in person
['GET',/^\/api\/search$/,srch.search,'user'],['GET',/^\/api\/chain$/,srch.chain,'user'],['GET',/^\/api\/protocol$/,srch.protocol,'user'],
['GET',/^\/api\/flow$/,market.flow,'user'],['GET',/^\/api\/yields$/,market.yields,'user'],['GET',/^\/api\/cot$/,cot.get,'user'],['GET',/^\/api\/series$/,ser.get,'user'],
// the owner's view of the market, read by clients
['GET',/^\/api\/thesis$/,thesis.get,'user'],['GET',/^\/api\/checkins$/,checkins.list,'user'],
// owner writes
['POST',/^\/api\/thesis$/,thesis.add,'owner'],['POST',/^\/api\/checkins$/,checkins.add,'owner'],
['GET',/^\/api\/exy$/,exy.list,'owner'],['POST',/^\/api\/exy$/,exy.upsert,'owner'],['DELETE',/^\/api\/exy\/(\d{4}-\d{2}-\d{2})$/,(q,e,m)=>exy.remove(q,e,m[1]),'owner'],
['GET',/^\/api\/status$/,status,'owner'],['POST',/^\/api\/cot\/sync$/,cot.sync,'owner'],
// chat is the owner's tool for now
['POST',/^\/api\/chat$/,ch.chat,'owner'],['GET',/^\/api\/chats$/,ch.chats,'owner'],['GET',/^\/api\/chats\/(\d+)$/,ch.getChat,'owner'],['DELETE',/^\/api\/chats\/(\d+)$/,ch.removeChat,'owner'],
// reports and requests
['GET',/^\/api\/reports$/,reports.list,'user'],['GET',/^\/api\/reports\/(\d+)$/,reports.get,'user'],
['POST',/^\/api\/reports$/,reports.send,'owner'],['DELETE',/^\/api\/reports\/(\d+)$/,reports.remove,'owner'],
['POST',/^\/api\/requests$/,reqs.create,'client'],['GET',/^\/api\/requests$/,reqs.mine,'client'],['DELETE',/^\/api\/requests\/(\d+)$/,reqs.cancel,'client'],
// owner admin
['GET',/^\/api\/admin\/users$/,users.list,'owner'],['POST',/^\/api\/admin\/users$/,users.create,'owner'],['PATCH',/^\/api\/admin\/users\/(\d+)$/,users.patch,'owner'],
['GET',/^\/api\/admin\/reports$/,reports.adminList,'owner'],['GET',/^\/api\/admin\/requests$/,reqs.adminList,'owner'],['PATCH',/^\/api\/admin\/requests\/(\d+)$/,reqs.adminPatch,'owner']];
export default{
async fetch(req,env,ctx){const u=new URL(req.url);if(!u.pathname.startsWith('/api/'))return env.ASSETS.fetch(req);
let seen=false;for(const[method,re,fn,who]of ROUTES){const m=u.pathname.match(re);if(!m)continue;seen=true;if(method!==req.method)continue;
try{let user=null;
if(who!=='public'){user=who==='invite'?await authInvite(req,env):await authenticate(req,env);if(!user)return err(env.WRITE_KEY?401:503,env.WRITE_KEY?'Missing or wrong key.':'WRITE_KEY is not set on the Worker yet.');
if(who==='owner'&&user.role!=='owner')return err(403,'Only the owner can do that.');if(who==='client'&&user.role!=='client')return err(403,'Only clients can do that.')}
return await fn(req,env,m,ctx,user)}catch(e){console.error(u.pathname,e);return err(500,'Something went wrong on the server.')}}
return seen?err(405,'Method not allowed.'):err(404,'No such endpoint.')},
async scheduled(ev,env,ctx){ctx.waitUntil(syncCot(env).catch(e=>console.error('cot sync failed',e)))}};
