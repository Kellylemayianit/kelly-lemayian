// Demo mode: used when the API is not reachable (for example the preview). Scripted replies, sample data, no AI.
import {demoSeries} from '../data/sample.js';
const sleep=(ms,sig)=>new Promise((res,rej)=>{const t=setTimeout(res,ms);sig?.addEventListener('abort',()=>{clearTimeout(t);rej(Object.assign(new Error('aborted'),{name:'AbortError'}))})});
export async function demoStream(text,mode,on,sig){
const t=text.toLowerCase(),asset=/btc|bitcoin/.test(t)?'BTC':/sol\b|solana/.test(t)&&mode!=='crypto'?'SOL':/eth\b|ethereum/.test(t)&&mode!=='crypto'?'ETH':/dollar|dxy/.test(t)&&!/eur/.test(t)?'DXY':'EURUSD';
const wantChart=/show|chart|plot|thesis/.test(t),wantTable=/compare|table/.test(t);
on.status({label:'Reading sample data'});await sleep(700,sig);
const reply=wantTable?'This is a demo reply with made-up numbers. On the live site I would fetch real figures and open a comparison table here.\n\nSources: sample data (demo mode).':`This is a demo reply, not the AI. ${asset==='EURUSD'?'EUR/USD is ▲ 0.6% this week in the sample data.':'The sample price moved ▲ 1.2% this week.'} On the live site I answer from your CFTC, DefiLlama and price data.\n\nSources: sample data (demo mode).`;
for(const w of reply.split(/(\s+)/)){on.text({t:w});await sleep(18,sig)}
if(wantChart&&!wantTable)on.panel(demoSeries(asset,90));
if(wantTable)on.panel({type:'table',title:'Sample comparison',columns:['','Solana','Base','Arbitrum'],rows:[['Total locked','$8.1B','$4.3B','$3.0B'],['7-day change','▲ 4.2%','▲ 2.8%','▲ 0.9%']],note:'Made-up numbers (demo mode).'});
on.chips({labels:['Show EUR/USD with my thesis','Compare Solana, Base and Arbitrum']});on.done({})}
