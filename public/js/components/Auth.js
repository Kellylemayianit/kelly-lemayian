// The sign-in page. Two forms: "set your password" (from an invite link) and "sign in". Both ask for the code drawn on the page.
// The code is a picture of 6 digits that is replaced every 45 seconds. The server makes it and checks it; nothing is sent to any other service.
import {h,tpl} from '../core/dom.js';import {state,set,subscribe} from '../core/store.js';import * as repo from '../core/repo.js';
const strength=p=>{const n=p.length,s=(n>=10)+(n>=14)+(/[a-z]/.test(p)&&/[A-Z\d\W]/.test(p));return n===0?[0,'']:n<10?[1,'Too short: use at least 10 characters']:s>=3?[3,'Strong']:s===2?[2,'Good']:[2,'Good enough, longer is better']};
function codeBox(){let c=null,left=0,tick=0,busy=false;
const pic=h('div',{class:'cpic','aria-hidden':'true'}),num=h('span',{class:'cnum'},''),ring=tpl('<svg class="ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.5" class="t"/><circle cx="18" cy="18" r="15.5" class="p"/></svg>'),
input=h('input',{id:'au-code',inputmode:'numeric',autocomplete:'off',maxlength:6,placeholder:'6 digits',pattern:'[0-9]*','aria-describedby':'au-code-h'}),
refresh=h('button',{type:'button',class:'chip o',onclick:()=>load()},'New picture');
const paint=()=>{num.textContent=c?String(Math.max(0,left)):'';const p=ring.querySelector('.p');if(p&&c){p.style.strokeDashoffset=String(97.4*(1-Math.max(0,left)/c.seconds))}};
async function load(){if(busy)return;busy=true;clearInterval(tick);input.value='';
try{c=await repo.authCode();pic.replaceChildren(tpl(c.svg));left=Math.round((c.exp-Date.now())/1000);paint();tick=setInterval(()=>{left=Math.round((c.exp-Date.now())/1000);if(left<=0){clearInterval(tick);busy=false;load();return}paint()},1000)}
catch(e){pic.replaceChildren(h('span',{class:'mu'},e.message));c=null;paint()}finally{busy=false}}
return{el:h('div',{class:'field'},h('label',{for:'au-code'},'Type the code you see'),h('div',{class:'cbox'},pic,h('div',{class:'ctl'},h('div',{class:'cring'},ring,num),refresh)),input,h('div',{id:'au-code-h',class:'mu'},'It changes every 45 seconds. This keeps automatic scripts out.')),load,stop:()=>clearInterval(tick),
get:()=>c&&{code:input.value.trim(),exp:c.exp,sig:c.sig},refetch:load,focus:()=>input.focus()}}
function form(a){const setup=a.mode==='setup',code=codeBox(),msg=h('div',{class:'err2',role:'alert'}),go=h('button',{class:'cta wide',type:'submit'},setup?'Open my desk':'Sign in');
const email=h('input',{id:'au-email',type:'email',autocomplete:'username',inputmode:'email',maxlength:120,required:true,placeholder:'you@example.com'}),
pw=h('input',{id:'au-pw',type:'password',autocomplete:setup?'new-password':'current-password',maxlength:128,required:true,placeholder:setup?'At least 10 characters':'Your password'}),
pw2=setup?h('input',{id:'au-pw2',type:'password',autocomplete:'new-password',maxlength:128,required:true,placeholder:'Type it again'}):null,
bar=h('div',{class:'sbar'},h('i')),sl=h('div',{class:'mu',role:'status'});
const show=h('button',{type:'button',class:'chip o','aria-pressed':false,onclick:()=>{const t=pw.type==='password';pw.type=t?'text':'password';if(pw2)pw2.type=pw.type;show.textContent=t?'Hide':'Show';show.setAttribute('aria-pressed',t)}},'Show');
pw.addEventListener('input',()=>{if(!setup)return;const[n,t]=strength(pw.value);bar.dataset.s=n;sl.textContent=t});
const f=h('form',{class:'authf',novalidate:true},
h('div',{class:'mk'},'R'),h('h1',{},setup?`Welcome, ${String(a.name||'').split(' ')[0]}`:'Sign in'),
h('p',{class:'mu'},setup?'Choose your email and a password. You will use them every time you come back.':'Your analyst’s thesis and reports, just for you.'),
a.note?h('div',{class:'note',role:'status'},a.note):null,
h('div',{class:'field'},h('label',{for:'au-email'},'Email'),email),
h('div',{class:'field'},h('div',{class:'lrow'},h('label',{for:'au-pw'},setup?'New password':'Password'),show),pw,...(setup?[bar,sl]:[])),
...(setup?[h('div',{class:'field'},h('label',{for:'au-pw2'},'Confirm password'),pw2)]:[]),
code.el,msg,go,
setup?null:h('button',{type:'button',class:'lnk',onclick:()=>set({auth:null,keyDlg:true})},'Owner? Use your key'),
h('p',{class:'mu fine'},setup?'This link works once. After this you sign in with your email, password and code.':'Forgot your password? Ask your analyst for a new link.'));
f.addEventListener('submit',async e=>{e.preventDefault();if(go.disabled)return;msg.textContent='';const cd=code.get();
if(!/^\S+@\S+\.\S+$/.test(email.value.trim())){msg.textContent='Enter your email address.';email.focus();return}
if(setup){if(pw.value.length<10){msg.textContent='Choose a password of at least 10 characters.';pw.focus();return}if(pw.value!==pw2.value){msg.textContent='The two passwords are not the same.';pw2.focus();return}}else if(!pw.value){msg.textContent='Enter your password.';pw.focus();return}
if(!cd||!/^\d{6}$/.test(cd.code)){msg.textContent='Type the 6 digits from the picture.';code.focus();return}
go.disabled=true;go.textContent=setup?'Setting up…':'Signing in…';
try{const body={email:email.value.trim(),password:pw.value,...cd};const r=setup?await repo.setupAccount(a.key,body):await repo.login(body);
code.stop();repo.setKey(r.token);set({auth:null});dispatchEvent(new Event('rd:reload'))}
catch(x){msg.textContent=x.message;if(setup&&x.status===409&&/already used/.test(x.message)){code.stop();set({auth:{mode:'login',note:'This link was already used. Sign in with your email and password.'}});return}code.refetch()}
finally{go.disabled=false;go.textContent=setup?'Open my desk':'Sign in'}});
code.load();return{el:f,focus:()=>email.focus(),stop:code.stop}}
export function mountAuth(){const host=document.getElementById('auth');let sig='',cur=null;
const paint=()=>{const a=state.auth,s=a?JSON.stringify([a.mode,a.key,a.note]):'';if(s===sig)return;sig=s;cur?.stop();cur=null;
if(!a){host.hidden=true;host.replaceChildren();document.body.classList.remove('authing');return}
cur=form(a);host.replaceChildren(h('div',{class:'authw'},cur.el));host.hidden=false;document.body.classList.add('authing');setTimeout(()=>cur&&cur.focus(),50)};
subscribe(paint);paint()}
