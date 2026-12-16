// Price series for the FX side. Crypto in USD: DefiLlama coins API. EUR/USD and the dollar index: Frankfurter (ECB daily reference rates).
export const ASSETS={EURUSD:{label:'EUR/USD',unit:'USD per euro',dec:4},DXY:{label:'Dollar index (DXY, calculated)',unit:'index',dec:2},BTC:{label:'BTC/USD',unit:'USD',dec:0},ETH:{label:'ETH/USD',unit:'USD',dec:0},SOL:{label:'SOL/USD',unit:'USD',dec:2}};
const COINS={BTC:'coingecko:bitcoin',ETH:'coingecko:ethereum',SOL:'coingecko:solana'};
const HOSTS=['https://api.frankfurter.app','https://api.frankfurter.dev/v1'];
const J=async(u,f=fetch)=>{const r=await f(u,{cf:{cacheTtl:600,cacheEverything:true},signal:AbortSignal.timeout(9000)});if(!r.ok)throw new Error(`${new URL(u).host} answered ${r.status}`);return r.json()};
const day=d=>new Date(d).toISOString().slice(0,10);
async function frank(q,days){const end=Date.now(),start=end-(days+6)*864e5;let last;for(const h of HOSTS){try{return await J(`${h}/${day(start)}..${day(end)}?${q}`)}catch(e){last=e}}throw last}
export async function series(asset,days=30){days=Math.max(7,Math.min(365,Math.round(days)||30));
if(COINS[asset]){const k=COINS[asset],start=Math.floor((Date.now()-days*864e5)/1000),d=await J(`https://coins.llama.fi/chart/${k}?start=${start}&span=${days}&period=1d`),p=d?.coins?.[k]?.prices;if(!Array.isArray(p)||p.length<2)throw new Error('DefiLlama coins returned no prices for '+asset);
return{asset,...ASSETS[asset],points:p.map(x=>({t:day(x.timestamp*1000),v:+x.price})),source:'DefiLlama coins API',note:'Daily prices.'}}
if(asset==='EURUSD'){const d=await frank('from=EUR&base=EUR&to=USD&symbols=USD',days),pts=Object.entries(d.rates||{}).map(([t,r])=>({t,v:r.USD})).filter(x=>x.v);if(pts.length<2)throw new Error('Frankfurter returned no EUR/USD rates');
return{asset,...ASSETS[asset],points:pts,source:'ECB reference rates via Frankfurter',note:'One reference rate per working day, not live.'}}
if(asset==='DXY'){const d=await frank('from=USD&base=USD&to=EUR,JPY,GBP,CAD,SEK,CHF&symbols=EUR,JPY,GBP,CAD,SEK,CHF',days),pts=Object.entries(d.rates||{}).filter(([,r])=>r.EUR&&r.JPY&&r.GBP&&r.CAD&&r.SEK&&r.CHF).map(([t,r])=>({t,v:+(50.14348112*r.EUR**0.576*r.JPY**0.136*r.GBP**0.119*r.CAD**0.091*r.SEK**0.042*r.CHF**0.036).toFixed(3)}));
if(pts.length<2)throw new Error('Frankfurter returned too few rates to calculate the dollar index');return{asset,...ASSETS.DXY,points:pts,source:'Calculated from ECB reference rates via Frankfurter',note:'Calculated from the public index formula, so it can differ slightly from the ICE value.'}}
throw new Error('Unknown asset '+asset)}
const back=(pts,n)=>{const last=pts.at(-1),cut=new Date(last.t).getTime()-n*864e5;let p=null;for(const x of pts){if(new Date(x.t).getTime()<=cut)p=x}return p};
const pc=(a,b)=>b&&b.v?+((a.v/b.v-1)*100).toFixed(2):null;
export function summary(s){const p=s.points,l=p.at(-1);return{asset:s.asset,label:s.label,latest:+l.v.toFixed(s.dec+1),as_of:l.t,change_1d_pct:pc(l,back(p,1)),change_7d_pct:pc(l,back(p,7)),change_30d_pct:pc(l,back(p,30)),range_high:+Math.max(...p.map(x=>x.v)).toFixed(s.dec+1),range_low:+Math.min(...p.map(x=>x.v)).toFixed(s.dec+1),points:p.length,source:s.source,note:s.note}}
