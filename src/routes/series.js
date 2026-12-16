import {json,err} from '../http.js';import {series,summary,ASSETS} from '../data/prices.js';import {overlay} from '../llm/tools.js';
export async function get(req,env){const u=new URL(req.url),a=u.searchParams.get('asset'),days=[30,90,365].includes(+u.searchParams.get('days'))?+u.searchParams.get('days'):90;
if(!ASSETS[a])return err(400,'Unknown asset.');
try{const s=await series(a,days);return json({type:'chart',asset:a,title:s.label,dec:s.dec,unit:s.unit,points:s.points,summary:summary(s),source:s.source,note:s.note,thesis:await overlay(env,a)})}
catch(e){return err(502,'The price source is not answering: '+(e.message||e))}}