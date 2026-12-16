import {h,icon} from '../core/dom.js';import {openMenu} from './Menus.js';
let ta,send,tools,foot,lab,H;
export function mountComposer(host,hd){H=hd;ta=h('textarea',{rows:1,placeholder:'Ask about the dollar, euro, BTC, ETH or SOL…','aria-label':'Message',onkeydown:e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();go()}},oninput:()=>{grow();upd()}});
send=h('button',{class:'send',type:'button',onclick:()=>H.busy()?H.stop():go()},icon('up',18));tools=h('button',{class:'cbtn',type:'button','data-menu':'tools','aria-label':'Tools',onclick:()=>openMenu('tools')},icon('plus',18),'Tools');foot=h('div',{class:'foot'});lab=h('span',{class:'mu'},'');
host.replaceChildren(h('div',{class:'cw'},h('div',{class:'cwi'},h('div',{class:'cmp'},ta,h('div',{class:'bt'},tools,h('div',{class:'sp'},lab,send))),foot)))}
const grow=()=>{ta.style.height='auto';ta.style.height=Math.min(ta.scrollHeight,200)+'px'};
function go(){const t=ta.value.trim();if(!t||H.busy())return;ta.value='';grow();upd();H.ask(t)}
function upd(){const busy=H.busy();send.disabled=!busy&&!ta.value.trim();send.replaceChildren(icon(busy?'stop':'up',18));send.setAttribute('aria-label',busy?'Stop answering':'Send')}
export function updateComposer(live,mode,ai){if(!H)return;upd();lab.textContent=!live?'Demo':ai&&ai.ready?String(ai.model).split('/').pop():'No AI key';lab.title=ai&&ai.ready?ai.provider+' · '+ai.model:'';ta.placeholder=mode==='crypto'?'Ask about chains, protocols, stablecoins or yields…':'Ask about the dollar, euro, BTC, ETH or SOL…';foot.textContent=live?(ai&&!ai.ready?'No AI key is set yet. Add NVIDIA_API_KEY in GitHub and redeploy.':'Answers cite their sources. Check important numbers before you act.'):'Demo mode: sample data and scripted replies, not the AI.'}
export function setComposer(t){ta.value=t;grow();upd();ta.focus();ta.setSelectionRange(t.length,t.length)}
export const focusComposer=()=>ta&&ta.focus();
