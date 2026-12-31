// Modified by the Folia project, 2026-12-31. See CHANGES.
import React,{useState} from 'react';
import {Copy,Check,ChevronDown,Sparkles,ShieldCheck} from 'lucide-react';

// This component receives only literal input, never an assembled request.
export function Question({text}){
 const [status,update]=useState('');
 async function copy(){
  try{await navigator.clipboard.writeText(text);update('Copied')}
  catch{update('Select to copy')}
  setTimeout(()=>update(''),1450);
 }
 return <div className="question-row">
  <div className="question-text" dir="auto">{text}</div>
  <button type="button" title="Copy my message" aria-label="Copy my message" onClick={copy}>
   {status==='Copied'?<Check size={13}/>:<Copy size={13}/>}{status}
  </button>
 </div>
}
export function Review({review,back,confirm,busy,scopeName}){
 const [open,toggle]=useState(false),[show,expand]=useState(false);
 const {params,sources,steps,skipped,partial,missing}=review;
 const project=true;
 const assets=sources.filter(item=>item.start==null&&item.bytes!=null).length;
 const count=sources.length-assets;
 const files=new Set(sources.map(item=>item.path)).size;
 return <article className="review-raw">
  <Question text={params.question}/>
  <div className="confirmation">
   <div className="context-line"><ShieldCheck size={14}/><b>{scopeName}</b><small>Local preview</small></div>
   {project&&<button className="source-list" type="button" aria-expanded={show} onClick={()=>expand(v=>!v)}><ChevronDown size={14}/>{count} {count===1?'excerpt':'excerpts'} · {files} {files===1?'file':'files'}{assets?' · '+assets+' name only':''}</button>}
   {project&&sources.length===0&&<p>No matching text. Only the question will be used{params.previous?' with the previous turn':''}.</p>}
   {project&&assets>0&&<p>Metadata only where indicated. ZIPs stay closed.</p>}
   {project&&(!!skipped||!!missing||partial)&&<p className="limits">{skipped} excluded · {missing} missing{partial?' · Some matches or files omitted':''}</p>}
   {params.previous&&<p>Includes the previous turn</p>}
   {show&&<div className="match-trace">{sources.map(({path,start,end,bytes,why,contents,partial},i)=><div key={i}><b>{path}</b><small>{start?'L'+start+(end!==start?'–'+end:''):bytes+' bytes'} · {contents||why}{partial?' · clipped':''}</small></div>)}
     <details><summary>Local search steps</summary>{steps.map(({action,info},i)=><small key={i}>{action} · {info}</small>)}</details>
   </div>}
   <button type="button" className="exact-preview" aria-expanded={open} onClick={()=>toggle(v=>!v)}>
    <ChevronDown size={14}/>Inspect exact message<span>{review.message.length.toLocaleString()} chars</span>
   </button>
   {open&&<pre className="outgoing-source">{review.message}</pre>}
   <div className="ai-actions"><button disabled={busy} onClick={back}>Back</button>
    <button className="ol-action" disabled={busy} onClick={confirm}><Sparkles size={13}/>Send</button>
   </div>
  </div>
 </article>
}
