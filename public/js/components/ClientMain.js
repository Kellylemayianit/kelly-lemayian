// What a client sees: their desk (the owner's thesis, their reports, a way to ask for an asset) and the report reader.
import {h,icon} from '../core/dom.js';import {state} from '../core/store.js';import {md} from '../core/md.js';import * as repo from '../core/repo.js';import * as desk from '../desk.js';import {thesisDay} from '../data/sample.js';import {usd,pct,cls} from '../core/format.js';import {set} from '../core/store.js';
const date=iso=>iso?new Date(iso).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'';
const ST={open:['Waiting',''],working:['In progress','work'],delivered:['Report ready','ok'],declined:['Not taken on','bad'],cancelled:['Cancelled','']},STEP={open:0,working:1,delivered:2};
const sec=(t,...k)=>h('section',{},h('h2',{class:'sh'},t),...k);
// ---- the request form keeps its own state, so re-drawing the page never wipes what you typed ----
let form=null;
function buildForm(){let sel=null,items=[],timer=0,ctl=null,busy=false;
const q=h('input',{type:'search',placeholder:'Search a chain or protocol, for example Aave or Base','aria-label':'Search DefiLlama',autocomplete:'off',maxlength:40}),list=h('div',{class:'pick',hidden:true}),chosen=h('div',{class:'chosen',hidden:true}),
note=h('textarea',{rows:3,maxlength:500,placeholder:'Anything you want me to look at? (optional)','aria-label':'Note'}),msg=h('div',{class:'err2',role:'status'}),go=h('button',{class:'cta',disabled:true},'Send request');
const paint=()=>{list.hidden=!items.length||!!sel;list.replaceChildren(...items.map(r=>h('button',{type:'button',class:'pk',onclick:()=>pick(r)},h('b',{},r.name),h('span',{class:'mu'},r.kind==='chain'?'Chain':r.category||'Protocol'),h('span',{class:'n mu',style:'margin-left:auto'},usd(r.tvl)))));
chosen.hidden=!sel;chosen.replaceChildren(...(sel?[h('span',{},h('b',{},sel.name),' ',h('span',{class:'mu'},sel.kind==='chain'?'chain':'protocol')),h('button',{type:'button',class:'chip o','aria-label':'Clear choice',onclick:()=>{sel=null;go.disabled=true;q.hidden=false;q.focus();paint()}},'Change')]:[]));q.hidden=!!sel;go.disabled=!sel||busy};
const pick=r=>{sel=r;items=[];msg.textContent='';paint()};
q.addEventListener('input',()=>{clearTimeout(timer);ctl?.abort();const t=q.value.trim();if(t.length<2){items=[];paint();return}
timer=setTimeout(async()=>{ctl=new AbortController();try{const d=await repo.search(t,ctl.signal);items=d?d.items.slice(0,8):[];msg.textContent=d?(items.length?'':'Nothing found with that name.'):'Search is not available right now.';paint()}catch(e){if(e.name!=='AbortError'){items=[];msg.textContent='Search is not available right now.';paint()}}},220)});
go.addEventListener('click',async()=>{if(!sel||busy)return;busy=true;go.disabled=true;msg.textContent='';
try{await desk.request({kind:sel.kind,name:sel.name,slug:sel.slug||'',note:note.value.trim()});msg.textContent='';sel=null;note.value='';q.value='';q.hidden=false;paint();msg.className='ok2';msg.textContent='Request sent. It will appear in your list below.';setTimeout(()=>{msg.className='err2';msg.textContent=''},4000)}
catch(e){msg.className='err2';msg.textContent=e.locked?'Please enter your key again.':e.message==='offline'?'Could not reach the server.':e.message}finally{busy=false;go.disabled=!sel}});
paint();return h('div',{class:'card2'},q,list,chosen,note,h('div',{class:'row2'},msg,go))}
// ---- pages ----
function thesisCard(){const t=state.thesis,c=state.checkins.slice(0,3);
if(!t)return h('div',{class:'card2'},h('b',{},'No thesis published yet'),h('div',{class:'mu'},'When your analyst writes one, it appears here.'));
const day=thesisDay(t.startedOn),w=Math.min(100,day/t.windowMax*100),dir=t.bias==='Up'?['▲ Looking for higher','up']:t.bias==='Down'?['▼ Looking for lower','dn']:['Neutral',''];
return h('div',{class:'card2'},h('div',{class:'mu'},'Current view'),h('b',{style:'font-size:18px;line-height:1.35'},t.title),
h('div',{class:'row2',style:'justify-content:flex-start;gap:14px;flex-wrap:wrap'},h('span',{class:'n '+dir[1],style:'font-weight:600'},dir[0]),t.level?h('span',{class:'mu'},'Wrong if '+t.level):null),
h('div',{class:'bar2'},h('i',{style:`width:${w}%`})),h('div',{class:'mu'},`Day ${day} of ${t.windowMax}`),
c.length?h('div',{class:'tl'},...c.map(x=>h('div',{class:'tli'},h('span',{class:'stc '+(x.status==='Stronger'?'ok':x.status==='Weaker'||x.status==='Invalidated'?'bad':'')},x.status),h('span',{},x.note),h('span',{class:'mu'},date(x.created_at))))):null)}
const mkc=m=>h('span',{class:'mkc '+(m==='crypto'?'crypto':'fx')},m==='crypto'?'Crypto':'FX');
let filter='all';
const FILTERS=[['all','All'],['fx','FX'],['crypto','Crypto'],['unread','Unread']];
const pills=()=>h('div',{class:'pills',role:'group','aria-label':'Filter reports'},...FILTERS.map(([k,l])=>h('button',{type:'button',class:'pill'+(filter===k?' on':''),'aria-pressed':filter===k,onclick:()=>{filter=k;set({})}},l)));
const shown=()=>state.reports.filter(r=>filter==='all'||(filter==='unread'?r.unread:r.market===filter));
function reportRow(r){return h('button',{class:'rrow',onclick:()=>{location.hash='#/r/'+r.id}},r.unread?h('span',{class:'dot','aria-label':'Unread'}):h('span',{class:'dot off','aria-hidden':'true'}),h('div',{style:'min-width:0;flex:1'},h('div',{class:'rmeta'},mkc(r.market),h('span',{class:'mu'},date(r.created_at))),h('b',{},r.title),h('div',{class:'pv'},r.preview.replace(/\n+\s*[-•*]\s+/g,' · ').replace(/[*`#]/g,'').replace(/\s+/g,' ').trim())))}
const track=r=>{const at=STEP[r.status];if(at===undefined)return null;return h('ol',{class:'trk','aria-label':'Progress'},...['Waiting','In progress','Report ready'].map((t,i)=>h('li',{class:i<at?'done':i===at?'now':'','aria-current':i===at?'step':null},h('i',{'aria-hidden':'true'}),t)))};
function requestRow(r){const[l,c]=ST[r.status]||[r.status,''];
return h('div',{class:'qcard'},h('div',{class:'qtop'},h('div',{style:'min-width:0;flex:1'},h('b',{},r.name),' ',h('span',{class:'mu'},r.kind==='chain'?'chain':'protocol'),r.note?h('div',{class:'mu'},'“'+r.note+'”'):null,h('div',{class:'mu'},date(r.created_at))),STEP[r.status]===undefined?h('span',{class:'stc '+c},l):null),track(r),
r.status==='open'?h('button',{class:'chip o',onclick:()=>desk.cancel(r.id)},'Cancel request'):r.status==='delivered'&&r.report_id?h('button',{class:'chip on',onclick:()=>{location.hash='#/r/'+r.report_id}},'Open the report'):null)}
function home(){const me=state.me,first=String(me?.name||'').split(' ')[0],unread=state.reports.filter(r=>r.unread).length,list=shown();
return h('div',{class:'col cl'},h('div',{class:'hero2'},h('h1',{},'Hello'+(first?', '+first:'')),h('div',{class:'mu',style:'font-size:14px'},unread?`${unread} new ${unread===1?'report':'reports'} for you.`:'You are all caught up.')),
sec('Where I stand',thesisCard()),
sec('Your reports',state.reports.length>1?pills():null,...(list.length?list.map(reportRow):[h('div',{class:'card2 mu'},state.reports.length?'Nothing matches that filter.':'Nothing here yet. When a report is sent to you, it appears here and you will see a dot until you open it.')])),
sec('Ask for an analysis',h('p',{class:'mu',style:'margin-bottom:8px'},'Pick a chain or protocol you want looked at. The report will arrive in your list above.'),form||(form=buildForm())),
state.reqs.length?sec('Your requests',...state.reqs.map(requestRow)):null)}
// ---- "Ask about this report": each report keeps its own thread, kept per person so a shared computer never mixes them up ----
const asks=new Map();let asksFor=null;
const STARTERS=['What is the main risk here?','What would prove this wrong?','Explain this in simple words'];
function askCard(rid){const who=state.me?.id;if(asksFor!==who){asks.clear();asksFor=who}const have=asks.get(rid);if(have)return have;
const st={left:null,busy:false,items:[]},thread=h('div',{class:'athread',role:'log','aria-live':'polite'}),input=h('input',{type:'text',maxlength:500,placeholder:'Ask about this report','aria-label':'Your question',autocomplete:'off',enterkeyhint:'send'}),
send=h('button',{class:'cta sq',type:'submit','aria-label':'Send question'},icon('up',18)),count=h('span',{class:'stc'}),sug=h('div',{class:'sug'}),msg=h('div',{class:'err2',role:'alert'});
const qa=it=>h('div',{class:'qa'},h('div',{class:'bub'},it.q),h('div',{class:'ans'},it.lookups&&it.lookups.length?h('div',{class:'looked'},...it.lookups.map(l=>h('span',{class:'lk'},icon('ck',12),'Looked up: '+l.replace(/^(Checking|Searching|Reading|Looking up)\s+/i,'')))):null,md(it.a)));
const paint=()=>{count.textContent=st.left===null?'':st.left===0?'None left today':`${st.left} left today`;count.hidden=st.left===null;const off=st.busy||st.left===0;input.disabled=off;send.disabled=off;
input.placeholder=st.left===0?'You are out of questions for today':'Ask about this report';
sug.replaceChildren(...(st.busy||st.left===0?[]:(st.chips||(st.items.length?[]:STARTERS)).map(t=>h('button',{type:'button',class:'sg',onclick:()=>go(t)},t))));
if(st.left===0&&!msg.textContent)msg.className='mu',msg.textContent='Your 5 questions come back at midnight, Nairobi time.'};
const reload=()=>repo.askHistory(rid).then(d=>{st.left=d.left;st.items=d.items;thread.replaceChildren(...d.items.map(qa));paint()}).catch(()=>{});
async function go(q){q=String(q||'').trim();if(q.length<2||st.busy||st.left===0)return;st.busy=true;st.chips=null;msg.className='err2';msg.textContent='';
const live=h('div',{class:'qa'},h('div',{class:'bub'},q)),stat=h('div',{class:'stat'},h('span',{class:'dots','aria-hidden':'true'},h('i'),h('i'),h('i')),'Thinking…'),ansEl=h('div',{class:'ans'}),looks=[];ansEl.append(stat);live.append(ansEl);thread.append(live);paint();live.scrollIntoView({block:'nearest'});
let text='',raf=0;const draw=()=>{raf=0;ansEl.replaceChildren(...(looks.length?[h('div',{class:'looked'},...looks.map(l=>h('span',{class:'lk'},icon('ck',12),'Looked up: '+l.replace(/^(Checking|Searching|Reading|Looking up)\s+/i,''))))]:[]),text?md(text):stat)};
try{await repo.askStream(rid,q,{ask:d=>{st.left=d.left},status:d=>{stat.lastChild.textContent=d.label+'…';if(!looks.includes(d.label))looks.push(d.label);if(!raf)raf=requestAnimationFrame(draw)},text:d=>{text+=d.t;if(!raf)raf=requestAnimationFrame(draw)},chips:d=>{st.chips=d.labels},error:d=>{msg.className='err2';msg.textContent=d.message;if(d.left!==undefined)st.left=d.left},done:d=>{if(d.left!==undefined)st.left=d.left}});
if(raf)cancelAnimationFrame(raf);draw();if(!text){live.remove()}else st.items.push({q,a:text,lookups:looks})}
catch(e){if(raf)cancelAnimationFrame(raf);live.remove();msg.className='err2';msg.textContent=e.locked?'':e.message==='offline'?'Could not reach the server.':e.message;await reload()}
finally{st.busy=false;paint()}}
const f=h('form',{class:'askf'},input,send);f.addEventListener('submit',e=>{e.preventDefault();const q=input.value;input.value='';go(q)});
const el=h('section',{class:'askc','aria-labelledby':'ask-h'},h('div',{class:'ah'},h('h2',{class:'sh',id:'ask-h'},'Ask about this report'),count),h('p',{class:'mu'},'Answers use this report and live market data. This is analysis, not financial advice.'),thread,sug,f,msg);
const a={el};asks.set(rid,a);reload();paint();return el}
function reader(){const r=state.rep,back=h('button',{class:'back',onclick:()=>{location.hash='#/'}},icon('chev',16),'Back to your desk');
if(r.loading)return h('div',{class:'col cl'},back,h('div',{class:'stat'},h('span',{class:'dots','aria-hidden':'true'},h('i'),h('i'),h('i')),'Opening…'));
if(r.error)return h('div',{class:'col cl'},back,h('div',{class:'err',role:'alert'},r.error));
const at=state.reports.findIndex(x=>x.id===r.id),newer=at>0?state.reports[at-1]:null,older=at>=0&&at<state.reports.length-1?state.reports[at+1]:null;
return h('div',{class:'col cl'},back,h('article',{class:'rep'},h('div',{class:'rmeta'},mkc(r.market),h('span',{class:'mu'},date(r.created_at))),h('h1',{},r.title),
r.summary?h('div',{class:'short'},h('b',{},'The short version'),h('p',{},r.summary)):null,md(r.body),...(r.panels||[]).map(p=>h('button',{class:'opened',onclick:()=>reader.open(p)},icon('panel',16),'Open in panel: '+p.title))),
askCard(r.id),
newer||older?h('nav',{class:'rnav','aria-label':'Other reports'},older?h('button',{class:'chip o',onclick:()=>{location.hash='#/r/'+older.id}},'Older: '+older.title):h('span'),newer?h('button',{class:'chip o',onclick:()=>{location.hash='#/r/'+newer.id}},'Newer: '+newer.title):null):null)}
let last='',node=null;
export function renderClient(root,openPanel){reader.open=openPanel;
const sig=JSON.stringify([filter,state.me&&[state.me.name],state.thesis,state.checkins.length,state.reports.map(r=>[r.id,r.unread,r.market]),state.reqs.map(r=>[r.id,r.status]),state.rep&&[state.rep.id,!!state.rep.loading,state.rep.error,state.rep.title,state.rep.market]]);
if(sig===last&&node&&root.firstElementChild===node)return;last=sig;node=state.rep?reader():home();root.replaceChildren(node);if(state.rep&&!state.rep.loading)root.scrollTop=0}
