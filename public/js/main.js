import {SPRITE} from './core/dom.js';import {state,set,subscribe,isClient} from './core/store.js';import {onRoute,parse} from './core/router.js';import {init,load} from './core/themes.js';import * as repo from './core/repo.js';
import {chat,onChange,ask,newChat,openChat,stop,retry,forget} from './chat.js';import * as desk from './desk.js';
import {renderSidebar} from './components/Sidebar.js';import {renderHeader} from './components/Header.js';import {renderMessages} from './components/Messages.js';import {mountComposer,updateComposer,setComposer} from './components/Composer.js';import {renderPanel} from './components/Panel.js';import {initMenus,renderMenu} from './components/Menus.js';import {mountPalette} from './components/SearchPalette.js';import {mountCheckin,mountThesis,mountKey,mountExy,mountStatus} from './components/Dialogs.js';import {mountClients,mountRequests,mountCompose,mountSent,openCompose,setPendingRequest} from './components/Admin.js';import {renderClient} from './components/ClientMain.js';import {mountAuth} from './components/Auth.js';import {toast} from './components/Toast.js';
const $=id=>document.getElementById(id);
// An access link (https://site/#k=KEY) signs this browser in. The key is then removed from the address bar.
// An invite link (https://site/#k=KEY) opens the set-password page. The key is kept in memory only and removed from the address bar.
let invite=null;{const m=location.hash.match(/^#k=([\w-]{8,200})/);if(m){invite=m[1];history.replaceState(null,'',location.pathname+location.search)}}
const lastPanel=()=>{for(let i=chat.msgs.length-1;i>=0;i--){const p=chat.msgs[i].panels;if(p&&p.length)return p.at(-1)}return null};
const lastUser=i=>{for(let j=i-1;j>=0;j--)if(chat.msgs[j].role==='user')return chat.msgs[j].text;return''};
const refreshMe=async()=>{try{const m=await repo.me();if(m)set({me:m})}catch{}};
const H={ask,retry,openPanel:p=>set({panel:p}),open:id=>{location.hash='#/c/'+id},newChat,openReport:id=>{location.hash='#/r/'+id},
goHome:()=>{if(parse().rid)location.hash='#/';else desk.goHome()},
del:async id=>{try{await repo.delChat(id);forget(id);set({chats:state.chats.filter(c=>c.id!==id)});if(chat.id===id)newChat()}catch(e){toast(e.message)}},
rerender:()=>renderChrome(),compose:setComposer,
sendReport:i=>{const m=chat.msgs[i];openCompose({title:lastUser(i).slice(0,100),body:m.text,panels:m.panels||[],fromChat:true})},
writeReport:()=>openCompose({}),
analyse:async r=>{setPendingRequest(r);newChat();set({mode:'crypto'});setComposer(`Analyse ${r.name} (${r.kind}) on DefiLlama for a client report. Cover how its value locked has moved, what is driving it, the main risks, and what to watch. `);try{await repo.patchRequest(r.id,'working');refreshMe()}catch{}}};
let shownPanel,key='',snap='';
function renderChrome(){renderSidebar($('sbh'),chat,H);renderHeader($('hdh'),chat,lastPanel);if(!isClient())updateComposer(state.live,state.mode,state.ai);$('shell').classList.toggle('open',state.drawer);if(state.panel!==shownPanel){shownPanel=state.panel;renderPanel($('rph'),state.panel)}renderMenu()}
function renderChat(){const el=$('chatlog');if(isClient()){renderClient(el,H.openPanel);return}
const near=el.scrollHeight-el.scrollTop-el.clientHeight<160,last=chat.msgs.at(-1);renderMessages(el,chat,state.mode,H);if(near||(chat.busy&&last&&!last.text))el.scrollTop=el.scrollHeight}
// Colours follow the market: FX is Harbor (blue), crypto is Dusk. Choosing a theme by hand in the account menu switches that off.
const market=()=>isClient()?(state.rep?.market||state.reports.find(r=>r.id===state.rep?.id)?.market||'fx'):state.mode;
const wanted=()=>state.theme==='custom'||!state.follow?state.theme:market()==='crypto'?'dusk':'harbor';
async function sync(){const id=wanted(),k=id+JSON.stringify(state.custom);if(k===key)return;key=k;try{await load(id,state.custom)}catch{set({theme:'harbor',follow:true})}}
// Everything a person needs on screen, loaded in parallel for their role.
async function loadAll(){const me=state.me;if(!me)return;const jobs=[repo.thesis(state.live).then(thesis=>set({thesis}))];
if(state.live)jobs.push(me.role==='client'?desk.loadClient():repo.chats().then(chats=>set({chats})));await Promise.all(jobs)}
async function boot(){
if(!state.live){set({me:{id:1,name:'Kelly',role:'owner'}});mountComposerOnce();await loadAll();return}
if(invite){const k=invite;invite=null;repo.clearKey();
try{const i=await repo.inviteInfo(k);set({me:null,auth:{mode:'setup',key:k,name:i.name}})}catch(e){set({me:null,auth:{mode:'login',note:e.offline?e.message:'That link was already used or is no longer valid. Sign in with your email and password, or ask for a new link.'}})}return}
if(!repo.hasKey()){set({me:null,auth:{mode:'login'}});return}
const me=await repo.me().catch(()=>null);if(!me)return;
set({me});mountComposerOnce();await loadAll();
if(me.role==='client'&&me.unread)toast(me.unread===1?'You have 1 new report':`You have ${me.unread} new reports`)}
function mountComposerOnce(){if(isClient())$('cwh').replaceChildren();else mountComposer($('cwh'),{ask,stop,busy:()=>chat.busy})}
const route=r=>{if(!state.me)return;if(isClient()){r.rid?desk.openReport(r.rid):desk.goHome();return}r.id?openChat(r.id):newChat()};
(async()=>{await init();document.body.insertAdjacentHTML('afterbegin',SPRITE);await sync();
// The health check and "who am I" do not depend on each other, so they run together.
const[hl]=await Promise.all([repo.ping()]);set({live:!!hl,ai:hl&&hl.ai||null});
initMenus(H);mountPalette(H);mountCheckin();mountThesis();mountKey();mountExy();mountStatus();mountAuth();mountClients();mountRequests(H);mountCompose();mountSent();
const sp=$('splash'),calm=matchMedia('(prefers-reduced-motion: reduce)').matches;if(sessionStorage.getItem('rd:s')||calm)sp.remove();else{sessionStorage.setItem('rd:s','1');setTimeout(()=>sp.classList.add('out'),1000);setTimeout(()=>sp.remove(),1600)}
subscribe(async()=>{await sync();renderChrome();renderChat()});
onChange(()=>{const s=[chat.busy,chat.id,chat.msgs.length,chat.err].join('|');if(s!==snap){snap=s;renderChrome()}renderChat()});
addEventListener('rd:refresh',()=>state.live&&loadAll());
addEventListener('rd:reload',async()=>{set({me:null,auth:null,chats:[],reports:[],reqs:[],checkins:[],rep:null,thesis:null,panel:null});Object.assign(chat,{id:null,msgs:[]});await boot();route(parse())});
$('scrim').addEventListener('click',()=>set({drawer:false}));addEventListener('keydown',e=>{if(e.key==='Escape'&&state.drawer)set({drawer:false})});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(state.theme==='auto'){key='';sync()}});
renderChrome();renderChat();await boot();onRoute(route);renderChrome();renderChat()})();
