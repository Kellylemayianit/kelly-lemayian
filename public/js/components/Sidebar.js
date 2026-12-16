import {h,icon} from '../core/dom.js';import {state,set} from '../core/store.js';import {openMenu} from './Menus.js';import {thesisDay} from '../data/sample.js';
let pend=null;
const initial=()=>String(state.me?.name||'K').trim().charAt(0).toUpperCase();
const who=()=>state.me?.name||'Kelly';
function thesisCard(onclick){const t=state.thesis,day=t?thesisDay(t.startedOn):0;
return t?h('button',{class:'pinc',onclick},h('b',{},t.title),h('div',{class:'bar'},h('i',{style:`width:${Math.min(100,day/t.windowMax*100)}%`})),h('small',{},`Day ${day} of ${t.windowMax}`+(t.level?` · wrong if ${t.level}`:''))):null}
const acct=sub=>h('button',{class:'acct','data-menu':'acct',onclick:()=>openMenu('acct')},h('div',{class:'av'},initial()),h('div',{},h('b',{style:'color:#fff;font-size:13px;display:block'},who()),h('span',{style:'font-size:11px;opacity:.7'},sub)),h('span',{style:'margin-left:auto'},icon('chev',16)));
const top=()=>h('div',{class:'top'},h('div',{class:'mk'},'R'),h('div',{},h('b',{},'Research desk'),h('small',{},state.me?.role==='client'?'Client desk':'Personal workspace')),h('div',{class:'sp'},state.me?.role==='client'?null:h('button',{class:'ibtn','aria-label':'Search',onclick:()=>set({searchOpen:true,drawer:false})},icon('s',18)),h('button',{class:'ibtn menub','aria-label':'Close menu',onclick:()=>set({drawer:false})},icon('x',18))));
function clientSidebar(host,H){const rows=state.reports.map(r=>h('div',{class:'row'+(state.rep&&state.rep.id===r.id?' on':''),role:'button',tabindex:0,onclick:()=>H.openReport(r.id),onkeydown:e=>{if(e.key==='Enter')H.openReport(r.id)}},r.unread?h('span',{class:'dot','aria-label':'Unread'}):icon('file',16),h('span',{style:r.unread?'font-weight:600;color:#fff':''},r.title)));
host.replaceChildren(h('aside',{class:'sb','aria-label':'Reports and account'},top(),h('button',{class:'newc',onclick:H.goHome},icon('chart',18),'Your desk'),h('div',{class:'gp'},'Pinned'),thesisCard(H.goHome)||h('div',{class:'mu',style:'padding:6px 12px;opacity:.8'},'No thesis published yet.'),h('div',{class:'gp'},'Reports'),
h('div',{class:'lst'},...(rows.length?rows:[h('div',{class:'mu',style:'padding:6px 12px;opacity:.8'},'No reports yet.')])),h('div',{class:'sbb'},acct('Account and settings'))))}
export function renderSidebar(host,chat,H){if(state.me?.role==='client')return clientSidebar(host,H);
const card=thesisCard(()=>H.ask('Is my thesis still on track?'))||h('button',{class:'pinc',onclick:()=>set({thDlg:true})},h('b',{},'Write your first thesis'),h('small',{},'Your view, its window, and what proves it wrong'));
const rows=state.chats.map(c=>h('div',{class:'row'+(chat.id===c.id?' on':''),role:'button',tabindex:0,onclick:()=>H.open(c.id),onkeydown:e=>{if(e.key==='Enter')H.open(c.id)}},icon('chat',16),h('span',{},c.title),
h('button',{class:'x','aria-label':pend===c.id?'Confirm delete':'Delete chat',onclick:e=>{e.stopPropagation();if(pend===c.id){pend=null;H.del(c.id)}else{pend=c.id;H.rerender();setTimeout(()=>{if(pend===c.id){pend=null;H.rerender()}},3000)}}},pend===c.id?h('span',{style:'font-size:11px;padding:0 6px;color:var(--dn)'},'Delete?'):icon('x',14))));
const n=state.me?.open_requests||0;
host.replaceChildren(h('aside',{class:'sb','aria-label':'Chats and account'},top(),
h('button',{class:'newc',onclick:H.newChat},icon('plus',18),'New chat'),
n?h('button',{class:'pinc req',onclick:()=>set({reqDlg:true,drawer:false})},h('b',{},n===1?'1 client request':n+' client requests'),h('small',{},'Tap to review and answer')):null,
h('div',{class:'gp'},'Pinned'),card,h('div',{class:'gp'},'Recent'),
h('div',{class:'lst'},...(rows.length?rows:[h('div',{class:'mu',style:'padding:6px 12px;opacity:.8'},state.live?'No chats yet. Ask something.':'Chats are saved on the live site.')])),h('div',{class:'sbb'},acct('Account and settings'))))}
