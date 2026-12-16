// The client side of the site: reports, requests and the owner's thesis. Everything here is read-only except asking for an asset.
import {state,set} from './core/store.js';import * as repo from './core/repo.js';import {toast} from './components/Toast.js';
let seq=0,ctl=null;
export async function loadClient(){const[reports,reqs,checkins]=await Promise.all([repo.reports().catch(()=>state.reports),repo.myRequests().catch(()=>state.reqs),repo.checkins()]);
set({reports,reqs,checkins,me:state.me&&{...state.me,unread:reports.filter(r=>r.unread).length}})}
export function goHome(){seq++;ctl?.abort();if(state.rep)set({rep:null,panel:null,drawer:false});else set({drawer:false});if(location.hash!==''&&location.hash!=='#/')history.replaceState(null,'','#/')}
// "Latest click wins": opening report 5 and then report 9 quickly never shows 5.
export async function openReport(id){const my=++seq;ctl?.abort();ctl=new AbortController();set({rep:{id,loading:true},panel:null,drawer:false});
try{const r=await repo.report(id,ctl.signal);if(my!==seq)return;
const reports=state.reports.map(x=>x.id===id?{...x,unread:false}:x);set({rep:r,reports,me:state.me&&{...state.me,unread:reports.filter(x=>x.unread).length}})}
catch(e){if(e.name==='AbortError'||my!==seq)return;set({rep:{id,error:e.message==='offline'?'Could not reach the server.':e.message}})}}
export async function request(b){const r=await repo.askAsset(b);set({reqs:[r,...state.reqs]});return r}
export async function cancel(id){try{await repo.cancelRequest(id);set({reqs:state.reqs.map(r=>r.id===id?{...r,status:'cancelled'}:r)})}catch(e){toast(e.message)}}
