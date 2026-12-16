import {h,tpl,icon} from '../core/dom.js';import {state,set} from '../core/store.js';import * as repo from '../core/repo.js';import {demoSeries} from '../data/sample.js';import {toast} from './Toast.js';
const fmt=(v,d)=>Number(v).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const sd=s=>new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
export function chartSvg(p,w,H,fs){const pts=p.points,n=pts.length,d=p.dec??2,th=p.thesis;let lo=Math.min(...pts.map(x=>x.v)),hi=Math.max(...pts.map(x=>x.v));
const lvl=th?parseFloat(String(th.level||'').replace(/,/g,'')):NaN,hasL=!!th&&th.bias!=='Neutral'&&isFinite(lvl);if(hasL){lo=Math.min(lo,lvl);hi=Math.max(hi,lvl)}const pad=(hi-lo)*.1||1;lo-=pad;hi+=pad;
const L=58,R=10,T=12,B=24,X=i=>L+i/(n-1)*(w-L-R),Y=v=>H-B-(v-lo)/(hi-lo)*(H-T-B);
let s=`<svg viewBox="0 0 ${w} ${H}" width="100%" role="img" aria-label="${p.title} over the last ${n-1} days" font-size="${fs}" font-family="Inter,sans-serif" style="touch-action:pan-y">`;
for(const f of[0,.33,.66,1]){const v=lo+(hi-lo)*f;s+=`<line x1="${L}" x2="${w-R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" style="stroke:var(--ln)"/><text x="${L-6}" y="${(Y(v)+4).toFixed(1)}" text-anchor="end" style="fill:var(--mu)">${fmt(v,d)}</text>`}
if(th){let si=pts.findIndex(x=>x.t>=th.started_on);if(si<0)si=n-1;const x0=X(si);s+=`<rect x="${x0.toFixed(1)}" y="${T}" width="${(w-R-x0).toFixed(1)}" height="${H-B-T}" style="fill:var(--ac);fill-opacity:.12"/><text x="${(w-R-x0<200?x0-6:x0+6).toFixed(1)}" y="${T+fs+2}" text-anchor="${w-R-x0<200?'end':'start'}" style="fill:var(--ac)">Thesis window, day ${th.day} of ${th.total}</text>`;
if(hasL)s+=`<line x1="${x0.toFixed(1)}" x2="${w-R}" y1="${Y(lvl).toFixed(1)}" y2="${Y(lvl).toFixed(1)}" stroke-width="1.5" stroke-dasharray="5 4" style="stroke:var(--hot)"/><text x="${w-R-4}" y="${(Y(lvl)+(th.bias==='Down'?-6:fs+4)).toFixed(1)}" text-anchor="end" style="fill:var(--hot)">I'm wrong ${th.bias==='Down'?'above':'below'} ${fmt(lvl,d)}</text>`}
s+=`<polyline class="draw" pathLength="1" points="${pts.map((x,i)=>X(i).toFixed(1)+','+Y(x.v).toFixed(1)).join(' ')}" fill="none" stroke-width="2.25" style="stroke:var(--ink)"/>`;
s+=`<text x="${L}" y="${H-6}" style="fill:var(--mu)">${sd(pts[0].t)}</text><text x="${w-R}" y="${H-6}" text-anchor="end" style="fill:var(--mu)">${sd(pts[n-1].t)}</text>`;
s+=`<g class="tip" visibility="hidden"><line y1="${T}" y2="${H-B}" style="stroke:var(--mu)"/><circle r="4" style="fill:var(--ink)"/><text y="${T+fs}" style="fill:var(--ink);font-weight:600"></text></g></svg>`;
const el=tpl(s);const g=el.querySelector('.tip'),ln=g.querySelector('line'),c=g.querySelector('circle'),tx=g.querySelector('text');
const move=e=>{const r=el.getBoundingClientRect(),xr=(e.clientX-r.left)/r.width*w,i=Math.max(0,Math.min(n-1,Math.round((xr-L)/(w-L-R)*(n-1)))),x=X(i);g.setAttribute('visibility','visible');ln.setAttribute('x1',x);ln.setAttribute('x2',x);c.setAttribute('cx',x);c.setAttribute('cy',Y(pts[i].v));tx.textContent=`${sd(pts[i].t)}  ${fmt(pts[i].v,d)}`;tx.setAttribute('x',x);tx.setAttribute('text-anchor',x<w*.3?'start':x>w*.7?'end':'middle')};
el.addEventListener('pointermove',move);el.addEventListener('pointerleave',()=>g.setAttribute('visibility','hidden'));return el}
// Latest click wins: clicking 1M then 1Y quickly ends on 1Y, and the slower answer for 1M is thrown away.
let rseq=0,rctl=null;
async function range(p,days){const my=++rseq;rctl?.abort();rctl=new AbortController();
const hit=state.live&&repo.cachedSeries(p.asset,days);if(!hit)set({panel:{...p,pending:days}});
try{const r=state.live?await repo.series(p.asset,days,rctl.signal):demoSeries(p.asset,days);if(my!==rseq)return;set({panel:{...p,...r,pending:undefined}})}
catch(e){if(e.name==='AbortError'||my!==rseq)return;set({panel:{...p,pending:undefined}});toast(e.locked?'Enter your key first':e.message==='offline'?'Could not reach the server':e.message||'Could not load that range')}}
export function renderPanel(el,p){if(!p){el.hidden=true;el.replaceChildren();return}el.hidden=false;
const head=h('div',{class:'rh'},h('div',{},h('b',{},p.title),h('div',{class:'mu'},p.type==='chart'?p.source:'Comparison')),h('button',{class:'ibtn','aria-label':'Close panel',onclick:()=>set({panel:null})},icon('x',18)));let body;
if(p.type==='chart'){const s=p.summary,n=p.points.length,cur=p.pending||(n<=40?30:n<=130?90:365),sm=innerWidth<=860,d=p.dec??2,c7=s.change_7d_pct;
body=h('div',{class:'rb'},h('div',{},h('span',{class:'big n'},fmt(s.latest,d)),' ',c7==null?null:h('span',{class:'n '+(c7>=0?'up':'dn'),style:'font-size:16px;font-weight:600'},`${c7>=0?'▲':'▼'} ${Math.abs(c7)}% in 7 days`)),
h('div',{},...[[30,'1M'],[90,'3M'],[365,'1Y']].map(([dd,l])=>h('button',{class:'chip '+(dd===cur?'on':'o'),'aria-pressed':dd===cur,onclick:()=>dd!==cur&&range(p,dd)},l))),
chartSvg(p,sm?340:504,sm?230:260,sm?10:11),
h('div',{},h('div',{class:'kv'},h('span',{class:'mu'},'Highest in range'),h('span',{class:'n'},fmt(s.range_high,d))),h('div',{class:'kv'},h('span',{class:'mu'},'Lowest in range'),h('span',{class:'n'},fmt(s.range_low,d))),h('div',{class:'kv'},h('span',{class:'mu'},'Latest data'),h('span',{class:'n'},sd(s.as_of))),p.thesis?h('div',{class:'kv'},h('span',{class:'mu'},'My view'),h('span',{},`${p.thesis.bias}, wrong if ${p.thesis.level||'[not set]'}`)):null),
p.note?h('div',{class:'mu'},p.note):null)}
else body=h('div',{class:'rb'},h('div',{class:'tbl'},h('table',{},h('thead',{},h('tr',{},...p.columns.map(c=>h('th',{scope:'col'},c)))),h('tbody',{},...p.rows.map(r=>h('tr',{},...r.map((c,i)=>i?h('td',{class:'n '+(/^▲/.test(c)?'up':/^▼/.test(c)?'dn':'')},c):h('th',{scope:'row',style:'font-weight:400;text-align:left;color:var(--mu)'},c))))))),p.note?h('div',{class:'mu'},p.note):null);
el.replaceChildren(head,body)}
