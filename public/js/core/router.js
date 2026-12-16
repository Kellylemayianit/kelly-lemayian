// #/c/12 = a chat (owner), #/r/7 = a report, anything else = home
export const parse=()=>{const m=location.hash.match(/^#\/(c|r)\/(\d+)/);return{id:m&&m[1]==='c'?+m[2]:null,rid:m&&m[1]==='r'?+m[2]:null}};
export const onRoute=f=>{addEventListener('hashchange',()=>f(parse()));f(parse())};
