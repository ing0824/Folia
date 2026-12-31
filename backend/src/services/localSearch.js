// Modified by the Folia project, 2026-12-31. See CHANGES.
// Read-only tools over the verified, in-memory snapshot. No user-supplied filesystem paths.
const normalize=s=>s.normalize('NFC').toLowerCase();
const citePattern=/\\(?:nocite|\w*cite\w*)\*?(?:\s*\[[^\]]*\])*\s*\{([^}]+)\}/gi;
const keysOf=s=>[...s.matchAll(citePattern)].flatMap(m=>m[1].split(',')).map(x=>x.trim()).filter(x=>x&&x!=='*');
const bibKey=s=>s.match(/^\s*@\w+\s*[{(]\s*([^,\s]+)\s*,/)?.[1];
const clean=s=>s.replace(/(^|[^\\])%.*/,'$1');
const maxPieces=10,maxBytes=10240,maxWidth=480;

function tools(index,texts){
 const rows=new Map();
 for(const f of index.files){
  if(f.included&&!f.asset&&texts.has(f.name))rows.set(f.name,texts.get(f.name).split(/\r\n?|\n/));
 }
 const trace=[];
 // Directory information stays local, even when the search finds nothing.
 function list(){
   trace.push({action:'List',info:rows.size+' text files'});
   return index.files.filter(f=>f.included);
 }
 function search(label,match,only=null){
   const hits=[];
   for(const [name,lines] of rows){
    if(only&&!only.has(name))continue;
    for(let i=0;i<lines.length;i++){
     const line=lines[i],score=match(line,name,i+1);
     if(score>0)hits.push({name,line:i+1,score});
    }
   }
   trace.push({action:'Search',info:label+' · '+hits.length+' matches'});
   return hits.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name)||a.line-b.line);
 }
 function read(name,start,end=start){
  if(!rows.has(name)||!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end-start>7)return null;
  const lines=rows.get(name);
  if(start>lines.length)return null;
  const to=Math.min(end,lines.length);
  return {path:name,start,end:to,source:lines.slice(start-1,to).join('\n')};
 }
 return {list,search,read,trace};
}
export function retrieve(index,texts,question,{active='',diagnostics=[]}={}){
 const api=tools(index,texts),files=api.list(),q=normalize(question);
 const pieces=[],seen=new Set(),keys=new Set(),mentions=new Set();
 let used=0,limited=false;
 function include(item,why){
  if(!item)return;
  const id=JSON.stringify([item.path,item.start,item.end]);
  if(seen.has(id))return;
  if(item.source?.split('\n').some(l=>l.length>maxWidth)){limited=true;return}
  const cost=Buffer.byteLength(item.source||'')+Buffer.byteLength(item.path)+80;
  if(pieces.length>=maxPieces||used+cost>maxBytes){limited=true;return}
  used+=cost;seen.add(id);pieces.push({...item,why});
  if(item.source){
   for(const k of keysOf(clean(item.source)))if(keys.size<6)keys.add(k);
  }
 }
 function take(hits,count,why){
  if(hits.length>count)limited=true;
  for(const h of hits.slice(0,count))include(api.read(h.name,h.line),why);
 }
 const askRefs=/引用|文献|引文|参考书|bibtex|bibliography|cit(?:e|ation)|references?/.test(q);
 const askAppendix=/附录|附加说明|append(?:ix|ices)/.test(q);
 const askMath=/均值|平均|公式|方差|equation|formula|mean|average/.test(q);
 const askAsset=/插图|图片|图像|附件|figure|image|\.png|\.jpg|pdf/.test(q);
 const scoped=new Set();
 for(const f of files){
  const n=normalize(f.name),short=n.split('/').pop();
  if(q.includes(n)||q.includes(short))scoped.add(f.name);
  if(f.asset&&(q.includes(n)||q.includes(short)||askAsset&&(!/pdf/.test(q)||n.endsWith('.pdf')))){
   include({path:f.name,bytes:f.size,contents:'Name and byte count only. Contents not read.'},'Metadata');
  }
 }
 const result=()=>({items:pieces,trace:api.trace,limited});
 const listing=/文件列表|文件结构|文件目录|哪些文件|所有文件|全部文件|目录结构|项目结构|list (?:all |project )?files|file tree|which files|see all files/.test(q);
 const readAll=/全文|完整(?:内容|正文|代码|源码)|通读|逐行|整篇|全部内容|full (?:file|text|content|source)|entire (?:file|paper)/.test(q);
 const rewrite=/润色|修正|改写|修复|改.{0,4}bug|修.{0,4}bug|纠错|调试|polish|rewrite|debug|proofread|fix\b/.test(q);
 const range=q.match(/(?:第\s*|\bl(?:ines?)?\s*)(\d{1,6})\s*(?:(?:到|至|[-–:])\s*l?(\d{1,6}))?\s*(?:行|\b)/i);
 const rawNames=[...scoped].filter(n=>texts.has(n));
 const targeted=rawNames.length?rawNames:files.filter(f=>texts.has(f.name)&&
   ((askAppendix&&/appendix|附录/i.test(f.name))||(/\.pdf$/i.test(f.name)&&/pdf/i.test(q))||
    (/主文件|主文档|主文|main file/.test(q)&&f.name===index.main))).map(f=>f.name);
 const primary=targeted[0]||[active,index.main,...texts.keys()].find(n=>n&&texts.has(n));
 // No silent substitution when a named file is excluded or missing.
 const named=q.match(/(?:[\p{L}\p{N}_.-]+\/)*[\w.-]+\.(?:tex|bib|sty|bst|cls|pdf|md|txt)\b/gu)||[];
 if(named.length&&!scoped.size&&!listing){api.trace.push({action:'Read',info:'Requested file is outside this scope or unavailable'});limited=true;return result()}
 function span(name,first=1,last=Infinity,why='Read',limit=36864){
  const source=texts.get(name);
  if(source===undefined||first<1||last<first)return;
  const lines=source.split('\n');
  const start=Math.max(1,first);
  if(start>lines.length){limited=true;return}
  const end=Math.min(last,lines.length),out=[];
  let bytes=0,cut=false;
  for(let n=start;n<=end;n++){
    const line=lines[n-1],cost=Buffer.byteLength(line)+1;
    if(bytes+cost>limit){
      if(!out.length)out.push(Buffer.from(line).subarray(0,limit-3).toString('utf8').replace(/\uFFFD$/,'')+'…');
      limited=cut=true;break
    }
    bytes+=cost;out.push(line)
  }
  if(!out.length)return;
  const row=files.find(f=>f.name===name);
  if(row?.partial)limited=true;
  const through=start+out.length-1;
  pieces.push({path:name,start,end:through,source:out.join('\n'),why:row?.pdf?'PDF text':why,
     partial:cut||row?.partial||false,complete:start===1&&through===lines.length&&!cut&&!row?.partial});
  used+=bytes;
  api.trace.push({action:'Read',info:name+' · L'+start+'–'+through+(cut?' · clipped':'')});
 }
 if(listing&&!readAll&&!rewrite){
   pieces.length=0;used=0;
   for(const f of files){
    if(pieces.length>=24||used>=11000){limited=true;break}
    const body=texts.get(f.name);
    if(body===undefined){pieces.push({path:f.name,bytes:f.size,contents:f.detail||'Non-text file. No content read.',why:'Metadata only'});continue}
    const lines=body.split('\n');
    let first=lines.findIndex(l=>l.trim()&&!l.trim().startsWith('%')&&!l.startsWith('[Page '));
    if(first<0)first=0;
    span(f.name,first+1,first+2,'Sample',450);
   }
   api.trace.push({action:'List',info:'Authorized samples only. Not full files.'});
   return result();
 }
 if(diagnostics.length){
   for(const {file,line} of diagnostics.slice(0,4)){
     if(!texts.has(file)||!Number.isInteger(line))continue;
     span(file,Math.max(1,line-4),line+4,'Error context',2000);
     const def=texts.get(file).split('\n')[line-1]?.match(/\\([A-Za-z@]{3,})/)?.[1];
     if(def)take(api.search('macro definitions',l=>l.includes('\\'+def)&&/\\(?:newcommand|def|providecommand|renewcommand)/.test(l)?1:0),2,'Definition');
   }
   if(pieces.length)return result();
 }
 if((range||readAll||rewrite||targeted.length&&/读取|正文|读一下|内容|打开|查看|read\b|content/.test(q))&&primary){
   if((askAppendix||named.length)&&!targeted.length){limited=true;return result()}
   const names=targeted.length?targeted:[primary];
   for(const name of names.slice(0,5)){
    const budget=Math.min(36864-used,Math.floor(36864/Math.min(5,names.length)));
    if(budget<64){limited=true;break}
    span(name,range?Number(range[1]):1,range?Number(range[2]||range[1]):Infinity,range?'Requested lines':'Requested text',budget);
   }
   if(names.length>5)limited=true;
   return result();
 }
 if(targeted.length&&!askAppendix&&!askRefs&&!askMath){
   for(const n of targeted.slice(0,4))span(n,1,18,'File excerpt',1900);
   return result();
 }
 if(askAsset)take(api.search('image references',l=>/\\includegraphics/.test(clean(l))&&!/pdf/.test(q)?1:0),2,'Figure reference');
 // Every bibliography entry is a possible exact search key, including unmatched citations.
 const candidates=api.search('citation keys',(line,name)=>{
   if(!name.toLowerCase().endsWith('.bib'))return 0;
   const k=bibKey(line);
   return k&&k.length>=3&&q.includes(normalize(k))?2:0;
 });
 for(const h of candidates.slice(0,4))mentions.add(bibKey(api.read(h.name,h.line).source));
 for(const k of keysOf(question))mentions.add(k);
 if(askRefs||mentions.size){
  const cites=api.search('citation sites',(line,name)=>{
    const here=keysOf(clean(line));if(!here.length)return 0;
    if(mentions.size&&!here.some(k=>mentions.has(k)))return 0;
    return scoped.has(name)?4:2;
  });
  take(cites,3,'Citation');
  for(const k of [...mentions].slice(0,4))keys.add(k);
 }
 if(askAppendix){
  const chapters=files.filter(f=>!f.asset&&/(?:appendix|appendices|附录)/i.test(f.name));
  const relevant=new Set(chapters.map(f=>f.name));
  const hits=api.search('appendix', (l,name)=>{
   if(!l.trim()||l.trimStart().startsWith('%'))return 0;
   if(/\\(?:\w*section|chapter)|\\appendix/.test(l))return /appendix|附录|\\appendix/i.test(l)?1:0;
   if(relevant.has(name)&&/校准|间隔|calibrat|interval/i.test(q)&&/校准|间隔|calibrat|interval/i.test(l))return 6;
   return relevant.has(name)?3:/appendix|附录/i.test(l)?2:0;
  });
  take(hits.filter(h=>h.score>=Math.max(2,hits[0]?.score||0)),2,'Appendix');
  for(const h of hits.filter(h=>h.score===1).slice(0,1)){
   if(!pieces.some(p=>p.path===h.name))include(api.read(h.name,h.line,h.line+1),'Appendix');
  }
 }
 if(askMath)take(api.search('equations',l=>/\\(?:bar|frac|sum|mean|overline)|均值|平均值|\bmean\b/i.test(clean(l))?4:/\$[^$]+\$|\\begin\{equation/.test(clean(l))?1:0),2,'Formula');
 const words=[...new Set(q.match(/[a-z0-9][\w:-]{2,}|[\u3400-\u9fff]{2,}/g)||[])]
  .filter(w=>! /^(?:the|and|that|which|what|where|from|this|find|show|file|tex|bib|pdf|main|references?|citation|cite|appendix|mean|formula|average|image|project|section|method|source|chapter|paper|png|jpg)$/.test(w))
  .slice(0,16);
 const phrases=[...q.matchAll(/["“「\u0060]([^"”」\u0060]{2,80})["”」\u0060]/g)].map(m=>m[1]).slice(0,6);
 const terms=[...phrases,...words].filter(w=>![...mentions].some(k=>normalize(k)===w));
 if(terms.length||!pieces.length&&scoped.size){
  const hits=api.search('keywords',(line,name)=>{
    if(!line.trim()||line.trimStart().startsWith('%'))return 0;
    const value=normalize(line);
    let score=0;
    for(const t of terms){
     if(value.includes(t)){score+=5;continue}
     if(t.length>2&&/[\u3400-\u9fff]/.test(t)){
       for(let i=0;i<t.length-1;i++)if(value.includes(t.slice(i,i+2)))score++;
     }
    }
    if(!score&&scoped.has(name)&&!askRefs&&!askMath&&!askAppendix)return 1;
    return score?score+(scoped.has(name)?4:0):0;
  });
  take(hits,3,'Keyword');
 }
 // Follow hits to the parent include, then resolve only the matching bibliography entry.
 const children=new Set(pieces.filter(p=>p.source&&p.path!==index.main&&p.path.endsWith('.tex')).map(p=>p.path.replace(/\.tex$/i,'')));
 if(children.size&&pieces.length<maxPieces){
  const parents=api.search('parent includes',l=>[...clean(l).matchAll(/\\(?:input|include)\s*\{([^}]+)\}/g)].some(m=>children.has(m[1].replace(/^\.\//,'').replace(/\.tex$/i,'')))?1:0);
  take(parents,2,'Included by');
 }
 for(const key of [...keys].slice(0,6)){
   const refs=api.search('bibliography entry',(l,n)=>/\.bib$/i.test(n)&&bibKey(l)===key?1:0);
   for(const h of refs.slice(0,1)){
    let end=h.line,complete=false;
    for(let offset=0;offset<8;offset++){
     const row=api.read(h.name,h.line+offset);
     if(!row||offset&&bibKey(row.source))break;
     end=row.end;
     if(/^\s*[})]\s*,?\s*$/.test(row.source)||offset===0&&/}\s*$/.test(row.source)){complete=true;break}
    }
    if(!complete)limited=true;
    include(api.read(h.name,h.line,end),'Bibliography');
   }
 }
 if(!pieces.length&&primary&&!askAppendix&&!askRefs&&!askAsset&&/论文|文稿|摘要|改进|写作|说明|manuscript|paper|abstract|summar|explain/.test(q))
   span(primary,1,18,'Opening excerpt',1800);
 return result();
}
