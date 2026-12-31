// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.4 • normalise ligatures, Unicode, hyphens and markup with offsets.
function normal(text,tex=false){
 let clean='',map=[],end=[];
 for(let i=0;i<text.length;){
  if(tex&&text[i]==='\\'){
   const m=/^\\[a-zA-Z@]+\*?/.exec(text.slice(i,i+128));
   if(m){i+=m[0].length;continue}
  }
  if(tex&&text[i]==='%'&&text[i-1]!=='\\'){let n=text.indexOf('\n',i);i=n<0?text.length:n+1;continue}
  const cp=String.fromCodePoint(text.codePointAt(i));
  for(const c of cp.normalize('NFKD').toLowerCase())if(/[\p{L}\p{N}]/u.test(c)){
   clean+=c;for(let j=0;j<c.length;j++){map.push(i);end.push(i+cp.length)}
  }
  i+=cp.length;
 }
 return {clean,map,end};
}
export function mapSource(doc,{lines,text,partial}){
 const clamp=n=>Math.max(1,Math.min(doc.lines,n));
 const first=clamp(Math.min(...lines)),last=clamp(Math.max(...lines));
 const start=doc.line(clamp(first-14)).from,stop=doc.line(clamp(last+14)).to;
 const src=normal(doc.sliceString(start,stop),true),needle=normal(text).clean;
 function hits(q){
  if(!q)return [];
  const out=[];
  for(let i=src.clean.indexOf(q);i>=0&&out.length<250;i=src.clean.indexOf(q,i+1)){
   const from=start+src.map[i],to=start+src.end[i+q.length-1];
   const l=doc.lineAt(from).number,r=doc.lineAt(to).number;
   out.push({from,to,l,r,score:Math.abs(l-first)+Math.abs(r-last)});
  }
  return out.sort((a,b)=>a.score-b.score);
 }
 const exact=hits(needle),a=exact[0];
 if(a)return {...a,approx:partial||/[$^_=+∑∫∞√≤≥]/.test(text)||doc.sliceString(a.from,a.to).includes('$')||needle.length<3||a.score>6||exact[1]?.score===a.score};
 if(needle.length>14){
  const left=hits(needle.slice(0,9))[0],right=hits(needle.slice(-9)).find(h=>left&&h.to>left.from&&h.to-left.from<needle.length*5+180);
  if(left&&right)return {from:left.from,to:right.to,l:left.l,r:right.r,approx:true};
 }
 return {from:doc.line(first).from,to:doc.line(last).to,l:first,r:last,approx:true};
}
