import {h,icon} from '../core/dom.js';import {md} from '../core/md.js';import {SUGGEST,greeting} from '../data/sample.js';import {state} from '../core/store.js';
// Each message keeps its own DOM node. While an answer streams, only the live message changes (and only the parts of it that changed),
// so the cost of a token does not grow with the length of the chat.
const rows=new WeakMap();let col=null,errEl=null,errSig='';
const slot=()=>h('div',{class:'s',hidden:true});
const mkAssistant=()=>{const s={md:slot(),stat:slot(),panels:slot(),acts:slot(),share:slot()},el=h('div',{class:'a'},s.md,s.stat,s.panels,s.acts,s.share);return{el,s,len:-1,st:null,pn:-1,ck:null,sh:null}};
const hero=(mode,{ask})=>h('div',{class:'col'},h('div',{class:'hero'},h('h1',{},greeting()),h('div',{class:'mu',style:'font-size:14px'},mode==='crypto'?'Ask about chains, protocols, stablecoins and yields.':'Ask about the dollar, the euro, or BTC, ETH and SOL as USD pairs.'),h('div',{class:'sug'},...SUGGEST[mode].map(([i,t])=>h('button',{onclick:()=>ask(t)},icon(i),h('span',{},t))))));
function update(e,m,i,chat,{ask,openPanel,sendReport}){const last=i===chat.msgs.length-1,live=last&&chat.busy,s=e.s;
if(m.text.length!==e.len){e.len=m.text.length;s.md.hidden=!m.text;s.md.replaceChildren(...(m.text?[md(m.text)]:[]))}
const st=live?'1'+(chat.status||(m.text?'':'Thinking…')):'';if(st!==e.st){e.st=st;s.stat.hidden=!live;s.stat.replaceChildren(...(live?[h('div',{class:'stat'},h('span',{class:'dots','aria-hidden':'true'},h('i'),h('i'),h('i')),st.slice(1))]:[]))}
const pn=(m.panels||[]).length;if(pn!==e.pn){e.pn=pn;s.panels.hidden=!pn;s.panels.replaceChildren(...(m.panels||[]).map(p=>h('button',{class:'opened',onclick:()=>openPanel(p)},icon('panel',16),'Open in panel: '+p.title)))}
const ck=last&&!chat.busy&&m.chips&&m.chips.length?m.chips.join('\u0001'):'';if(ck!==e.ck){e.ck=ck;s.acts.hidden=!ck;s.acts.replaceChildren(...(ck?[h('div',{class:'acts'},...m.chips.map(c=>h('button',{class:'act',onclick:()=>ask(c)},c)))]:[]))}
const sh=!live&&!!m.text&&state.live&&state.me?.role==='owner';if(sh!==e.sh){e.sh=sh;s.share.hidden=!sh;s.share.replaceChildren(...(sh?[h('button',{class:'act',onclick:()=>sendReport(i)},icon('file',16),'Send as report')]:[]))}}
export function renderMessages(root,chat,mode,H){
if(!chat.msgs.length&&!chat.err){col=null;root.replaceChildren(hero(mode,H));return}
if(!col||root.firstElementChild!==col){col=h('div',{class:'col'});root.replaceChildren(col)}
const kids=chat.msgs.map((m,i)=>{let e=rows.get(m);
if(m.role==='user'){if(!e){e={el:h('div',{class:'u'},m.text)};rows.set(m,e)}return e.el}
if(!e){e=mkAssistant();rows.set(m,e)}update(e,m,i,chat,H);return e.el});
if(chat.err){const sig=chat.err+'|'+(chat.last&&!chat.busy);if(sig!==errSig||!errEl){errSig=sig;errEl=h('div',{class:'err',role:'alert'},h('span',{},chat.err),chat.last&&!chat.busy?h('button',{class:'act',onclick:H.retry},'Try again'):null)}kids.push(errEl)}
if(kids.length!==col.children.length||kids.some((k,j)=>k!==col.children[j]))col.replaceChildren(...kids)}
