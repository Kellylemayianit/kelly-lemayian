import {h} from '../core/dom.js';import {state,set,subscribe} from '../core/store.js';import * as repo from '../core/repo.js';import {usd,pct,cls} from '../core/format.js';
export function mountPalette(H){const root=h('div',{class:'pal',hidden:true,role:'dialog','aria-modal':'true','aria-label':'Search'});let i=0,items=[],was=false,remote=[],busy=false,fail=false,ctl=null,timer=0;
const input=h('input',{class:'pi',role:'combobox','aria-expanded':'true','aria-controls':'pl',placeholder:'Search chats, chains and protocols, or ask a question',autocomplete:'off'}),list=h('div',{class:'pl',id:'pl',role:'listbox'}),note=h('div',{class:'mu',style:'padding:6px 16px',hidden:true});
const close=()=>set({searchOpen:false}),pick=x=>{close();x.run()};
const draw=()=>{const raw=input.value.trim(),t=raw.toLowerCase(),groups=[];
if(raw)groups.push(['Ask',[{l:'Ask: '+raw.slice(0,70),s:'Send to the chat',run:()=>H.ask(raw)}]]);
const cs=state.chats.filter(c=>!t||c.title.toLowerCase().includes(t)).slice(0,4);if(cs.length)groups.push(['Chats',cs.map(c=>({l:c.title,s:'Chat',run:()=>H.open(c.id)}))]);
const ch=remote.filter(r=>r.kind==='chain'),pr=remote.filter(r=>r.kind==='protocol');
if(ch.length)groups.push(['Chains',ch.map(r=>({l:r.name,s:'Chain',tvl:r.tvl,run:()=>H.ask(`Tell me about the ${r.name} chain on DefiLlama`)}))]);
if(pr.length)groups.push(['Protocols',pr.map(r=>({l:r.name,s:r.category,tvl:r.tvl,d7:r.d7,run:()=>H.ask(`Tell me about ${r.name} (protocol) on DefiLlama`)}))]);
items=groups.flatMap(([,a])=>a);i=Math.min(i,Math.max(items.length-1,0));let k=0;const rows=[];
for(const[g,a]of groups){rows.push(h('div',{class:'gh',role:'presentation'},g));for(const x of a){const j=k++;rows.push(h('div',{role:'option',id:'o'+j,class:'op'+(j===i?' on':''),'aria-selected':j===i,onclick:()=>pick(x)},h('b',{},x.l),h('span',{class:'mu'},x.s),x.tvl!=null?h('span',{class:'tv n'},usd(x.tvl),x.d7!=null?h('span',{class:cls(x.d7),style:'margin-left:10px'},pct(x.d7)):null):null))}}
if(!rows.length)rows.push(h('div',{class:'empty'},busy?'Searching…':'Type to search chats, chains and protocols.'));
list.replaceChildren(...rows);input.setAttribute('aria-activedescendant','o'+i);note.textContent=busy?'Searching DefiLlama…':raw.length>=2&&fail&&state.live?'DefiLlama search is unavailable right now.':'';note.hidden=!note.textContent};
const run=()=>{clearTimeout(timer);ctl?.abort();const t=input.value.trim();if(t.length<2||!state.live){remote=[];busy=false;fail=false;draw();return}busy=true;draw();
timer=setTimeout(async()=>{ctl=new AbortController();try{const d=await repo.search(t,ctl.signal);remote=d?d.items:[];fail=!d}catch(e){if(e.name==='AbortError')return;remote=[];fail=true}busy=false;draw()},200)};
input.addEventListener('input',()=>{i=0;draw();run()});
input.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){i=Math.min(i+1,items.length-1);draw();e.preventDefault()}else if(e.key==='ArrowUp'){i=Math.max(i-1,0);draw();e.preventDefault()}else if(e.key==='Enter'&&items[i])pick(items[i]);else if(e.key==='Escape')close()});
root.append(h('div',{class:'box2'},input,note,list));root.addEventListener('mousedown',e=>{if(e.target===root)close()});document.body.append(root);
addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){if(state.me?.role==='client')return;e.preventDefault();set({searchOpen:!state.searchOpen})}});
subscribe(s=>{if(s.searchOpen===was)return;was=s.searchOpen;root.hidden=!was;if(was){input.value='';i=0;remote=[];fail=false;busy=false;draw();input.focus()}})}
