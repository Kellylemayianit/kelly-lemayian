const KEY='rd:v4',P=['theme','custom','mode','follow'];
let saved={};try{saved=JSON.parse(localStorage.getItem(KEY))||{}}catch{}
export const state={theme:'harbor',custom:null,mode:'fx',drawer:false,searchOpen:false,menu:null,dlg:false,thDlg:false,keyDlg:false,exyDlg:false,statusDlg:false,clientsDlg:false,reqDlg:false,repDlg:false,sentDlg:false,
follow:true,auth:null,panel:null,chats:[],thesis:null,live:false,ai:null,themeError:'',
me:null,checkins:[],reports:[],reqs:[],rep:null,...saved};
const subs=new Set();
export const subscribe=f=>(subs.add(f),()=>subs.delete(f));
export function set(p){Object.assign(state,p);try{localStorage.setItem(KEY,JSON.stringify(Object.fromEntries(P.map(k=>[k,state[k]]))))}catch{}subs.forEach(f=>f(state))}
export const isOwner=()=>!state.me||state.me.role==='owner';
export const isClient=()=>state.me?.role==='client';
