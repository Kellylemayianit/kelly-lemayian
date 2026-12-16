import {h,icon} from '../core/dom.js';import {state,set} from '../core/store.js';
export function renderHeader(host,chat,lastPanel){
if(state.me?.role==='client'){const title=state.rep?(state.rep.title||'Report'):'Your desk';
host.replaceChildren(h('header',{class:'hdr'},h('button',{class:'hb menub','aria-label':'Open menu',onclick:()=>set({drawer:true})},icon('menu',18)),h('span',{class:'tt',style:'display:block'},title),h('button',{class:'hb'+(state.panel?' on':''),disabled:!state.panel,'aria-label':'Close results panel',onclick:()=>set({panel:null})},icon('panel',16),h('span',{},'Panel'))));return}
const title=chat.msgs.find(m=>m.role==='user')?.text||'New chat',lp=lastPanel();
host.replaceChildren(h('header',{class:'hdr'},h('button',{class:'hb menub','aria-label':'Open menu',onclick:()=>set({drawer:true})},icon('menu',18)),
h('div',{class:'seg',role:'group','aria-label':'Market'},...[['fx','FX'],['crypto','Crypto']].map(([k,l])=>h('button',{class:state.mode===k?'on':'','aria-pressed':state.mode===k,onclick:()=>set({mode:k})},l))),
h('span',{class:'tt'},title),h('button',{class:'hb'+(state.panel?' on':''),disabled:!state.panel&&!lp,'aria-label':'Toggle results panel',onclick:()=>set({panel:state.panel?null:lp})},icon('panel',16),h('span',{},'Panel'))))}
