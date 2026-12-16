import {state,set} from './core/store.js';import * as repo from './core/repo.js';import {demoStream} from './core/demo.js';import {toast} from './components/Toast.js';
// One owner chat is on screen at a time. `run` counts navigations and questions: anything that belongs to an older run is ignored, so a slow answer can never land in the wrong chat.
export const chat={id:null,msgs:[],busy:false,status:'',err:'',ctl:null,last:'',run:0};
let notify=()=>{};export const onChange=f=>{notify=f};
// While an answer streams, the screen is redrawn at most once per frame, not once per token.
let raf=0;const schedule=()=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;notify()})};
// The last chats you opened stay in memory, so switching back is instant while a fresh copy loads in the background.
const loaded=new Map(),KEEP=12;
const remember=(id,msgs,mode)=>{loaded.delete(id);loaded.set(id,{msgs,mode});while(loaded.size>KEEP)loaded.delete(loaded.keys().next().value)};
export const forget=id=>loaded.delete(id);
export const refreshChats=async()=>{if(state.live&&state.me?.role==='owner')set({chats:await repo.chats()})};
// Updates the sidebar list in place instead of fetching the whole list again after every answer.
function upsertChat(id,title,mode){const old=state.chats.find(c=>c.id===id);set({chats:[{id,title:old?old.title:title,mode:old?old.mode:mode,updated_at:new Date().toISOString()},...state.chats.filter(c=>c.id!==id)].slice(0,60)})}
export function stop(){chat.ctl?.abort()}
export function newChat(){stop();chat.run++;Object.assign(chat,{id:null,msgs:[],busy:false,status:'',err:'',ctl:null});set({panel:null,drawer:false});if(location.hash!==''&&location.hash!=='#/')history.replaceState(null,'','#/');notify()}
export async function openChat(id){if(chat.id===id&&chat.msgs.length)return;stop();const my=++chat.run;
const hit=loaded.get(id);if(hit){Object.assign(chat,{id,msgs:hit.msgs,busy:false,status:'',err:'',ctl:null});set({panel:null,mode:hit.mode,drawer:false});notify()}
const c=await repo.getChat(id);if(my!==chat.run)return;
if(!c){if(hit)return;toast('That chat could not be opened');return newChat()}
remember(c.id,c.messages,c.mode);
if(hit&&hit.msgs.length===c.messages.length&&hit.msgs.at(-1)?.text===c.messages.at(-1)?.text)return;
Object.assign(chat,{id:c.id,msgs:c.messages,busy:false,status:'',err:'',ctl:null});set({panel:null,mode:c.mode,drawer:false});notify()}
export async function ask(text){text=String(text||'').trim();if(!text||chat.busy)return;chat.err='';chat.last=text;chat.msgs.push({role:'user',text});const a={role:'assistant',text:'',panels:[],chips:[]};chat.msgs.push(a);chat.busy=true;chat.status='';chat.ctl=new AbortController();const run=++chat.run,live=()=>chat.run===run;notify();
const on={chat:d=>{if(!live())return;chat.id=d.id;history.replaceState(null,'','#/c/'+d.id);upsertChat(d.id,d.title,state.mode)},
text:d=>{a.text+=d.t;if(live()){chat.status='';schedule()}},status:d=>{if(live()){chat.status=d.label;notify()}},
panel:d=>{a.panels.push(d);if(live()){set({panel:d});notify()}},chips:d=>{a.chips=d.labels;if(live())notify()},error:d=>{if(live()){chat.err=d.message;notify()}},done:()=>{}};
try{if(state.live)await repo.stream({text,mode:state.mode,chat_id:chat.id},on,chat.ctl.signal);else await demoStream(text,state.mode,on,chat.ctl.signal)}
catch(e){if(live()&&e.name!=='AbortError'){if(e.locked)chat.err='Enter your key to use the chat.';else chat.err=e.message||'Something went wrong.'}}
if(!live())return;const id=chat.id;if(id)forget(id);
chat.busy=false;chat.status='';chat.ctl=null;if(!a.text&&!a.panels.length){const k=chat.msgs.indexOf(a);if(k>=0)chat.msgs.splice(k,1)}notify()}
export function retry(){if(chat.busy||!chat.last)return;if(chat.msgs.at(-1)?.role==='user')chat.msgs.pop();chat.err='';notify();ask(chat.last)}
