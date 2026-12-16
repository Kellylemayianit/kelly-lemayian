export const json=(d,s=200,h={})=>new Response(JSON.stringify(d),{status:s,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...h}});
export const err=(s,m)=>json({error:m},s);
export const body=async req=>{try{return await req.json()}catch{return null}};
export const now=()=>new Date().toISOString().replace(/\.\d+Z$/,'Z');
