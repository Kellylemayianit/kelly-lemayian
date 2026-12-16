// Small, safe markdown: paragraphs, lists, **bold**, `code`, and coloured ▲ / ▼ changes. Built with DOM nodes, never innerHTML.
const INL=/(\*\*[^*]+\*\*|`[^`]+`|[▲▼]\s?[+\-−]?\d[\d,.]*\s?%)/g;
function inline(t){const out=[];for(const part of t.split(INL)){if(!part)continue;let e;
if(part.startsWith('**')&&part.endsWith('**')&&part.length>4){e=document.createElement('b');e.textContent=part.slice(2,-2)}
else if(part.startsWith('`')&&part.endsWith('`')&&part.length>2){e=document.createElement('code');e.textContent=part.slice(1,-1)}
else if(/^[▲▼]/.test(part)){e=document.createElement('span');e.className='n '+(part[0]==='▲'?'up':'dn');e.textContent=part}
else e=document.createTextNode(part);out.push(e)}return out}
export function md(text){const root=document.createElement('div');root.className='md';
for(const block of text.trim().split(/\n{2,}/)){if(!block.trim())continue;const lines=block.split('\n');let el;
if(lines.every(l=>/^\s*[-*•]\s+/.test(l))){el=document.createElement('ul');for(const l of lines){const li=document.createElement('li');li.append(...inline(l.replace(/^\s*[-*•]\s+/,'')));el.append(li)}}
else if(lines.every(l=>/^\s*\d+[.)]\s+/.test(l))){el=document.createElement('ol');for(const l of lines){const li=document.createElement('li');li.append(...inline(l.replace(/^\s*\d+[.)]\s+/,'')));el.append(li)}}
else{el=document.createElement('p');lines.forEach((l,i)=>{if(i)el.append(document.createElement('br'));el.append(...inline(l))});if(/^sources?:/i.test(block.trim()))el.className='src'}
root.append(el)}return root}
