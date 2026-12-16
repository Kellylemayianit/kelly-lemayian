// Owner dialogs: clients and their access links, the request queue, writing and sending reports, and the list of what you sent.
import {h} from '../core/dom.js';import {state,set} from '../core/store.js';import * as repo from '../core/repo.js';import {toast} from './Toast.js';import {mk} from './Dialogs.js';
const when=iso=>iso?new Date(iso).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'Never';
const copy=async(t,label)=>{try{await navigator.clipboard.writeText(t);toast(label+' copied')}catch{toast('Select it and copy by hand')}};
const link=k=>location.origin+'/#k='+k;
const liveOnly=body=>{if(state.live)return false;body.replaceChildren(h('div',{class:'empty'},'This needs the live site.'));return true};
const msgOf=e=>e.locked?'Enter your key again.':e.message==='offline'?'Could not reach the server.':e.message;
const refreshMe=async()=>{try{const m=await repo.me();if(m)set({me:m})}catch{}};
// A button that needs a second click within 3 seconds, so nothing is deleted or reset by accident.
const twice=(label,sure,fn)=>{const b=h('button',{class:'chip o',type:'button'},label);let t=0;b.addEventListener('click',()=>{if(t){clearTimeout(t);t=0;b.textContent=label;fn();return}b.textContent=sure;t=setTimeout(()=>{t=0;b.textContent=label},3000)});return b};
const REQ={open:['Waiting',''],working:['In progress','work'],delivered:['Delivered','ok'],declined:['Declined','bad'],cancelled:['Cancelled','']};
// ---- the report being written: set by "Send as report" on a chat answer, by a client request, or empty ----
let ctx={},pendingRequest=null;
export const setPendingRequest=r=>{pendingRequest=r};
export function openCompose(c={}){ctx={title:'',body:'',panels:[],...c};set({repDlg:true})}
// ---- clients ----
export function mountClients(){
const name=h('input',{id:'cn',maxlength:60,placeholder:'Client name, for example Ann Wanjiru','aria-label':'Client name'}),err=h('div',{class:'err2',role:'alert'}),add=h('button',{class:'cta'},'Add client'),made=h('div',{class:'keybox',hidden:true}),body=h('div',{class:'tbl2'});
const show=(c,what)=>{made.hidden=false;made.replaceChildren(h('b',{},`${what} for ${c.name}`),h('p',{class:'mu',style:'margin:4px 0 8px'},'This is the only time the link is shown. Send it privately. It works once: they choose their email and password, then sign in with those.'),
h('input',{readonly:true,value:link(c.key),'aria-label':'Access link',onfocus:e=>e.target.select()}),h('div',{class:'acts',style:'justify-content:flex-start'},h('button',{class:'cta',onclick:()=>copy(link(c.key),'Link')},'Copy link')))};
const load=async()=>{if(liveOnly(body))return;try{const rows=(await repo.clients()).filter(x=>x.role==='client');
body.replaceChildren(rows.length?h('table',{},h('thead',{},h('tr',{},h('th',{},'Client'),h('th',{},'Sign-in'),h('th',{},'Last seen'),h('th',{},'Waiting'),h('th',{},''))),h('tbody',{},...rows.map(c=>h('tr',{style:c.disabled?'opacity:.55':''},h('td',{},c.name,c.disabled?h('div',{class:'mu'},'Access turned off'):null),h('td',{},c.has_password?h('span',{},c.email):h('span',{class:'mu'},'Link not used yet')),h('td',{},when(c.last_seen)),h('td',{class:'n'},String(c.open_requests)),
h('td',{style:'white-space:nowrap'},h('button',{class:'chip o',onclick:async()=>{try{await repo.patchClient(c.id,{disabled:!c.disabled});load()}catch(e){toast(msgOf(e))}}},c.disabled?'Turn on':'Turn off'),twice('Reset sign-in','Sure? Click again',async()=>{try{show(await repo.patchClient(c.id,{rotate:true}),'New sign-in link');load()}catch(e){toast(msgOf(e))}})))))):h('div',{class:'empty'},'No clients yet. Add the first one above.'))}catch(e){body.replaceChildren(h('div',{class:'empty'},msgOf(e)))}};
const go=async()=>{const n=name.value.trim();if(n.length<2){err.textContent='Give the client a name.';name.focus();return}add.disabled=true;err.textContent='';
try{const c=await repo.addClient(n);name.value='';show(c,'Access link ready');load()}catch(e){err.textContent=msgOf(e)}finally{add.disabled=false}};
add.addEventListener('click',go);name.addEventListener('keydown',e=>{if(e.key==='Enter')go()});
mk('clientsDlg',h('dialog',{class:'dlg w','aria-labelledby':'cdt'},h('h2',{id:'cdt'},'Clients and access'),h('p',{class:'mu',style:'margin-bottom:12px'},'Each client gets their own link. They set their own password from the link. They can read your thesis and reports, ask 5 questions a day about a report, and ask for assets. Reset sign-in gives them a new link and ends their old sessions. Turn off a client and they are signed out on their next click.'),
h('div',{style:'display:grid;grid-template-columns:1fr auto;gap:10px;align-items:start'},h('div',{class:'field',style:'margin:0'},name),add),err,made,body,h('div',{class:'acts'},h('button',{class:'cta l',onclick:()=>set({clientsDlg:false})},'Close'))),()=>{err.textContent='';made.hidden=true;load();name.focus()})}
// ---- the request queue ----
export function mountRequests(H){const body=h('div',{class:'tbl2'});
const load=async()=>{if(liveOnly(body))return;try{const rows=await repo.requests();
body.replaceChildren(rows.length?h('div',{class:'qlist'},...rows.map(r=>{const[l,c]=REQ[r.status]||[r.status,''],live=r.status==='open'||r.status==='working';
return h('div',{class:'qrow'},h('div',{style:'min-width:0;flex:1'},h('b',{},r.name),' ',h('span',{class:'mu'},`${r.kind==='chain'?'chain':'protocol'} · ${r.client} · ${when(r.created_at)}`),r.note?h('div',{class:'mu'},'“'+r.note+'”'):null),h('span',{class:'stc '+c},l),
live?h('button',{class:'chip on',onclick:()=>{set({reqDlg:false});H.analyse(r)}},'Analyse'):null,live?h('button',{class:'chip o',onclick:async()=>{try{await repo.patchRequest(r.id,'declined');load();refreshMe()}catch(e){toast(msgOf(e))}}},'Decline'):null)})):h('div',{class:'empty'},'No requests yet. Clients can ask for any chain or protocol from their desk.'))}catch(e){body.replaceChildren(h('div',{class:'empty'},msgOf(e)))}};
mk('reqDlg',h('dialog',{class:'dlg w','aria-labelledby':'qdt'},h('h2',{id:'qdt'},'Client requests'),h('p',{class:'mu',style:'margin-bottom:12px'},'Analyse opens a new chat with the question filled in. When the answer looks right, use “Send as report” under it and the client gets it in their list.'),body,h('div',{class:'acts'},h('button',{class:'cta l',onclick:()=>set({reqDlg:false})},'Close'))),()=>{load();refreshMe()})}
// ---- write and send a report ----
export function mountCompose(){
const title=h('input',{id:'rt',maxlength:120,placeholder:'For example: Raydium, a closer look'}),text=h('textarea',{id:'rb',rows:10,placeholder:'Write the report. **Bold**, lists and a Sources line work.'}),err=h('div',{class:'err2',role:'alert'}),btn=h('button',{class:'cta'},'Send report');
const attach=h('input',{type:'checkbox',id:'rp',checked:true,style:'width:auto;min-height:0'}),attachRow=h('label',{class:'chk',for:'rp'},attach,h('span',{id:'rpt'})),reqBox=h('input',{type:'checkbox',id:'rq',checked:true,style:'width:auto;min-height:0'}),reqRow=h('label',{class:'chk',for:'rq'},reqBox,h('span',{id:'rqt'}));
const mFx=h('input',{type:'radio',name:'mkt',id:'mk1',value:'fx',checked:true,style:'width:auto;min-height:0'}),mCr=h('input',{type:'radio',name:'mkt',id:'mk2',value:'crypto',style:'width:auto;min-height:0'}),summ=h('textarea',{id:'rs',rows:2,maxlength:300,placeholder:'One or two sentences. Clients see this first.'});
const all=h('input',{type:'radio',name:'aud',id:'au1',checked:true,style:'width:auto;min-height:0'}),some=h('input',{type:'radio',name:'aud',id:'au2',style:'width:auto;min-height:0'}),list=h('div',{class:'chl',hidden:true});let people=[];
const who=()=>[...list.querySelectorAll('input:checked')].map(i=>+i.value);
const sync=()=>{list.hidden=!some.checked};all.addEventListener('change',sync);some.addEventListener('change',sync);
const loadPeople=async()=>{try{people=(await repo.clients()).filter(x=>x.role==='client'&&!x.disabled)}catch{people=[]}
const pre=ctx.request?ctx.request.user_id:null;list.replaceChildren(...(people.length?people.map(p=>h('label',{class:'chk'},h('input',{type:'checkbox',value:p.id,checked:p.id===pre,style:'width:auto;min-height:0'}),h('span',{},p.name))):[h('div',{class:'mu'},'You have no clients yet.')]));
document.getElementById('au1t').textContent=`Everyone (${people.length} ${people.length===1?'client':'clients'})`};
btn.addEventListener('click',async()=>{const t=title.value.trim(),b=text.value.trim();if(t.length<3){err.textContent='Give the report a title.';title.focus();return}if(!b){err.textContent='Write the report first.';text.focus();return}
const audience=some.checked?'some':'all',recipients=who();if(audience==='some'&&!recipients.length&&!(ctx.request&&reqBox.checked)){err.textContent='Choose at least one client, or send to everyone.';return}
btn.disabled=true;err.textContent='';
try{const r=await repo.sendReport({title:t,body:b,panels:attach.checked&&ctx.panels.length?ctx.panels:[],market:mCr.checked?'crypto':'fx',summary:summ.value.trim(),audience,recipients,...(ctx.request&&reqBox.checked?{request_id:ctx.request.id}:{})});
if(ctx.request&&reqBox.checked)pendingRequest=null;set({repDlg:false});toast(r.delivered_to==='everyone'?'Sent to all clients':`Sent to ${r.delivered_to} ${r.delivered_to===1?'client':'clients'}`);refreshMe()}
catch(e){err.textContent=msgOf(e)}finally{btn.disabled=false}});
mk('repDlg',h('dialog',{class:'dlg w','aria-labelledby':'rdt'},h('h2',{id:'rdt'},'Send a report'),reqRow,h('div',{class:'field'},h('label',{for:'rt'},'Title'),title),h('div',{class:'field'},h('label',{},'Market (sets the colours the client sees)'),h('div',{class:'mrow'},h('label',{class:'chk',for:'mk1'},mFx,h('span',{},'FX, blue')),h('label',{class:'chk',for:'mk2'},mCr,h('span',{},'Crypto, Dusk')))),h('div',{class:'field'},h('label',{for:'rs'},'The short version (optional)'),summ),h('div',{class:'field'},h('label',{for:'rb'},'Report'),text),attachRow,
h('div',{class:'field',style:'margin-top:8px'},h('label',{},'Who gets it'),h('label',{class:'chk',for:'au1'},all,h('span',{id:'au1t'},'Everyone')),h('label',{class:'chk',for:'au2'},some,h('span',{},'Only these clients')),list),err,
h('div',{class:'acts'},h('button',{class:'cta l',onclick:()=>set({repDlg:false})},'Cancel'),btn)),
()=>{if(!state.live){set({repDlg:false});toast('This needs the live site');return}
if(!ctx.request&&pendingRequest&&ctx.fromChat)ctx.request=pendingRequest;
title.value=ctx.title||(ctx.request?`${ctx.request.name}: analysis`:'');text.value=ctx.body||'';summ.value='';(ctx.request||state.mode==='crypto'?mCr:mFx).checked=true;err.textContent='';const priv=!!ctx.request;all.checked=!priv;some.checked=priv;list.hidden=!priv;
const np=(ctx.panels||[]).length;attachRow.hidden=!np;attach.checked=true;document.getElementById('rpt').textContent=`Attach the ${np===1?'chart or table':np+' charts and tables'} from this answer`;
reqRow.hidden=!ctx.request;reqBox.checked=true;if(ctx.request)document.getElementById('rqt').textContent=`This answers ${ctx.request.client}’s request for ${ctx.request.name}`;
loadPeople();title.focus()})}
// ---- what you already sent ----
export function mountSent(){const body=h('div',{class:'tbl2'});
const load=async()=>{if(liveOnly(body))return;try{const rows=await repo.sentReports();
body.replaceChildren(rows.length?h('table',{},h('thead',{},h('tr',{},h('th',{},'Report'),h('th',{},'To'),h('th',{},'Opened'),h('th',{},'Sent'),h('th',{},''))),h('tbody',{},...rows.map(r=>h('tr',{},h('td',{},r.title),h('td',{},r.audience==='all'?'Everyone':r.targeted+(r.targeted===1?' client':' clients')),h('td',{class:'n'},String(r.reads)),h('td',{},when(r.created_at)),h('td',{},twice('Delete','Sure? Click again',async()=>{try{await repo.delReport(r.id);load();refreshMe()}catch(e){toast(msgOf(e))}})))))):h('div',{class:'empty'},'You have not sent any reports yet.'))}catch(e){body.replaceChildren(h('div',{class:'empty'},msgOf(e)))}};
mk('sentDlg',h('dialog',{class:'dlg w','aria-labelledby':'sdt'},h('h2',{id:'sdt'},'Sent reports'),body,h('div',{class:'acts'},h('button',{class:'cta l',onclick:()=>set({sentDlg:false})},'Close'))),load)}
