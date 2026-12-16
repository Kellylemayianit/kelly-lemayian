// Streams one assistant turn from an OpenAI-compatible Chat Completions API (NVIDIA build.nvidia.com) and runs tools until the model is done.
const strip=(()=>{ // removes <think>...</think> reasoning that some models inline in their text, even when split across chunks
return()=>{let buf='',think=false;return{push(t){buf+=t;let out='';for(;;){if(think){const i=buf.indexOf('</think>');if(i<0){buf=buf.slice(Math.max(0,buf.length-8));return out}buf=buf.slice(i+8);think=false;buf=buf.replace(/^\s+/,'')}else{const i=buf.indexOf('<think>');if(i>=0){out+=buf.slice(0,i);buf=buf.slice(i+7);think=true;continue}const keep=Math.min(buf.length,6);const k=buf.slice(buf.length-keep).lastIndexOf('<');if(k>=0&&'<think>'.startsWith(buf.slice(buf.length-keep+k))){out+=buf.slice(0,buf.length-keep+k);buf=buf.slice(buf.length-keep+k);return out}out+=buf;buf='';return out}}},flush(){const o=think?'':buf;buf='';return o}}}})();
export const toOpenAiTools=defs=>defs.map(d=>({type:'function',function:{name:d.name,description:d.description,parameters:d.input_schema}}));
const abortErr=()=>Object.assign(new Error('Stopped.'),{name:'AbortError'});
const sleep=(ms,sig)=>new Promise((res,rej)=>{if(sig?.aborted)return rej(abortErr());const t=setTimeout(res,ms);sig?.addEventListener('abort',()=>{clearTimeout(t);rej(abortErr())},{once:true})});
const RETRY=new Set([429,500,502,503,504]);
const delay=(a,ra)=>ra>0?Math.min(ra,8)*1000:Math.min(600*2**a+Math.random()*300,4000);
const httpError=(s,t)=>Object.assign(new Error(s===401||s===403?'NVIDIA rejected the API key. Check NVIDIA_API_KEY.':s===429?'NVIDIA is rate limiting this key (free tier is about 40 requests a minute). Wait a moment and try again.':`The AI service answered ${s}. ${String(t).slice(0,160)}`),{http:true});
// Opens one streaming request. Retries rate limits, server errors and network failures with backoff, and gives up on silence.
// Returns {r, arm, done, timedOut}: call arm(ms) on every chunk to restart the silence timer, and done() when finished.
async function open(url,init,signal,{headerMs,retries}){
for(let a=0;;a++){if(signal?.aborted)throw abortErr();
const ctl=new AbortController();let timedOut=false,t=0;const arm=ms=>{clearTimeout(t);t=setTimeout(()=>{timedOut=true;ctl.abort()},ms)},onAbort=()=>ctl.abort(),done=()=>{clearTimeout(t);signal?.removeEventListener('abort',onAbort)};
signal?.addEventListener('abort',onAbort,{once:true});arm(headerMs);
try{const r=await fetch(url,{...init,signal:ctl.signal});
if(r.ok)return{r,arm,done,timedOut:()=>timedOut};
const ra=+r.headers.get('retry-after')||0,body=await r.text().catch(()=>'');done();
if(RETRY.has(r.status)&&a<retries){await sleep(delay(a,ra),signal);continue}
throw httpError(r.status,body)}
catch(e){done();if(signal?.aborted)throw abortErr();if(e.http)throw e;
if(a<retries){await sleep(delay(a),signal);continue}
throw new Error(timedOut?'The AI service took too long to answer. Try again.':'Could not reach the AI service. Try again.')}}}
// signal: abort it to stop everything (the upstream request is cancelled too).
// terminal: tool names that only display something. When a round contains nothing but those and the model has finished speaking, we stop instead of paying for one more round.
export async function run({url='https://integrate.api.nvidia.com/v1',key,model,system,messages,tools,runTool,onText,onStatus,signal,terminal=new Set(),maxSteps=6,maxTokens=1600,headerMs=45000,idleMs=90000,retries=2}){
const msgs=[{role:'system',content:system},...messages],oaTools=toOpenAiTools(tools),endpoint=url.replace(/\/$/,'')+'/chat/completions';let spoke=false;
for(let step=0;step<maxSteps;step++){
const init={method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json',accept:'text/event-stream'},body:JSON.stringify({model,messages:msgs,tools:oaTools,tool_choice:'auto',stream:true,max_tokens:maxTokens,temperature:.2})};
const{r,arm,done,timedOut}=await open(endpoint,init,signal,{headerMs,retries});
const calls=[];let text='',first=true;const f=strip(),rd=r.body.getReader(),dec=new TextDecoder();let buf='';
const emit=t=>{if(!t)return;if(first&&spoke)onText('\n\n');first=false;spoke=true;text+=t;onText(t)};
try{arm(idleMs);
for(;;){const{value,done:fin}=await rd.read();if(fin)break;arm(idleMs);buf+=dec.decode(value,{stream:true});let i;
while((i=buf.indexOf('\n\n'))>=0){const raw=buf.slice(0,i);buf=buf.slice(i+2);for(const line of raw.split('\n')){if(!line.startsWith('data:'))continue;const d=line.slice(5).trim();if(!d||d==='[DONE]')continue;let ev;try{ev=JSON.parse(d)}catch{continue}
if(ev.error)throw new Error(ev.error.message||'The AI service reported an error.');const dl=ev.choices?.[0]?.delta;if(!dl)continue;
if(typeof dl.content==='string'&&dl.content)emit(f.push(dl.content));
for(const tc of dl.tool_calls||[]){const c=calls[tc.index??0]||(calls[tc.index??0]={id:'',name:'',args:''});if(tc.id)c.id=tc.id;if(tc.function?.name)c.name+=tc.function.name;if(tc.function?.arguments)c.args+=tc.function.arguments}}}}}
catch(e){if(signal?.aborted)throw abortErr();if(timedOut())throw new Error('The AI service stopped responding. Try again.');throw e}
finally{done();rd.cancel().catch(()=>{})}
emit(f.flush());
const used=calls.filter(c=>c&&c.name);if(!used.length)return;
used.forEach((c,k)=>{if(!c.id)c.id='call_'+step+'_'+k});
msgs.push({role:'assistant',content:text||null,tool_calls:used.map(c=>({id:c.id,type:'function',function:{name:c.name,arguments:c.args||'{}'}}))});
for(const c of used){if(signal?.aborted)throw abortErr();onStatus&&onStatus(c.name);let out,inp={};try{inp=c.args?JSON.parse(c.args):{}}catch{out={error:'The tool arguments were not valid JSON.'}}
if(!out)try{out=await runTool(c.name,inp)}catch(e){out={error:String(e.message||e)}}msgs.push({role:'tool',tool_call_id:c.id,content:JSON.stringify(out).slice(0,12000)})}
if(used.every(c=>terminal.has(c.name))&&(text.trim()||(used.every(c=>c.name==='suggest_followups')&&spoke)))return}
throw new Error('The assistant took too many steps. Try a simpler question.')}
