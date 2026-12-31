// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.4 · 2026-12-30. Authorisation and rollback are local to this project tab.
import React,{useState,useRef,useEffect} from 'react';
import api from '../../services/api.js';
import {safeRepair,decideRound} from './repairRules.js';
import {X,RotateCcw} from 'lucide-react';
export default function RepairPane({confirmed,revision,project,logs,content,active,editor,run,model,effort,provider,ready,stopCompile,flush,onShow,expanded,collapse}){
 const [enabled,arm]=useState(false),[auto,apply]=useState(false),[online,send]=useState(false);
 const [pending,show]=useState(null),[budget,setBudget]=useState(2),[status,statusSet]=useState(''),[running,working]=useState(false);
 const key='folia.repair.14.'+project.id;
 const [journal,update]=useState(()=>{try{return JSON.parse(localStorage.getItem(key)||'[]')}catch{return []}});
 const current=useRef(null),action=useRef(null),undo=useRef(null),lock=useRef(false),last=useRef(null);
 const errors=logs.filter(l=>l.type==='error');
 const candidate=safeRepair(content,errors[0],active);
 current.current={content,active,errors,candidate,enabled,auto,online,budget,model,provider,effort,ready,run};
 function record(msg,extra){
   const entry={when:new Date().toISOString(),msg,extra};
   update(old=>{const all=[entry,...old].slice(0,50);try{localStorage.setItem(key,JSON.stringify(all))}catch{}return all});
   statusSet(msg);
 }
 function cancel(){
   const a=action.current;a?.abort();if(a?.compiling)stopCompile();arm(false);show(null);record('Cancelled · no further rounds');
 }
 useEffect(()=>()=>action.current?.abort(),[]);
 useEffect(()=>{if(enabled){arm(false);show(null);statusSet('Settings changed. Enable again to confirm.')}},[model,effort,provider,online,budget,auto]);
 async function verify(p,c,signal){
   if(!c.ready||!c.model)throw Error('Authorization, credits or quota not verified. Stopped.');
   const res=await fetch('/api/assistant/send',{method:'POST',headers:{'Content-Type':'application/json','X-TexOwl':'1'},signal,
     body:JSON.stringify({projectId:project.id,revision,file:p.file,error:{file:p.file,line:p.line,message:c.errors[0]?.message},provider:c.provider,model:c.model,effort:c.effort,explicit:true,noAutoReload:confirmed,message:p.prompt})});
   if(!res.ok)throw Error('Provider refused or quota exhausted. Stopped.');
   let result='';
   for(const line of (await res.text()).split('\n').filter(Boolean)){
     const frame=JSON.parse(line);if(frame.error)throw Error('Provider error. No retry.');
     if(frame.answer)result=frame.answer;
   }
   if(result.trim()!=='APPROVE')throw Error('No exact approval. No source changed.');
 }
 async function start(confirmed=false){
   if(lock.current)return;
   const c=current.current;
   if(!c.enabled)return;
   if(!c.errors.length){statusSet('Watching this project for compiler errors.');return}
   if(!c.candidate){record('No safe edit. Open the indicated TeX file and review manually.');return}
   if(c.online&&!c.ready){record('Subscription or quota not verified. No text sent.');arm(false);return;}
   if(!confirmed&&(!c.auto||c.online)){
     show(c.candidate);onShow();statusSet(c.online?'Review the exact outgoing message before sending.':'Review the local correction.');return;
   }
   if(confirmed&&(!pending||pending.expected!==c.content||pending.file!==c.active||pending.prompt!==c.candidate.prompt)){record('Source changed. Review again.');show(null);return}
   lock.current=true;working(true);show(null);
   const ctl=new AbortController();action.current=ctl;
   try{
    let text=c.content,list=c.errors;
    const assertLive=()=>{if(ctl.signal.aborted)throw Error('Cancelled');if(!current.current.enabled||current.current.active!==c.active)throw Error('Scope changed. Stopped.')};
    await flush();assertLive();
    if(window.openLeafPending?.())throw Error('Pending save. Stopped.');
    const res=await api.post('/projects/'+project.id+'/history/checkpoints',{label:'Before repair · '+new Date().toISOString().slice(0,19)});
    const hash=res.data.data.id;
    if(!hash)throw Error('No restore point. Stopped.');
    for(let n=1;n<=c.budget;n++){
      assertLive();
      const patch=safeRepair(text,list[0],c.active);if(!patch){record('No safe next edit. Stopped.');break}
      if(c.online)await verify(patch,c,ctl.signal);
      assertLive();
      const first=undo.current;
      if(!editor.current?.applyRevision(c.active,text,patch.from,patch.to,patch.next))throw Error('Document changed. Stopped.');
      text=patch.updated;
      undo.current={file:c.active,original:first?.expected===patch.expected&&first.file===c.active?first.original:c.content,expected:text};
      record('Round '+n+' · '+patch.file+' L'+patch.line,{before:patch.before,after:patch.after,checkpoint:hash});
      await flush();assertLive();if(window.openLeafPending?.())throw Error('Save not confirmed. Stopped.');
      ctl.compiling=true;
      const result=await current.current.run({repair:true,clean:true});
      ctl.compiling=false;assertLive();
      if(!result||result.cancelled||result.timedOut)throw Error('Recompile did not complete. Stopped.');
      const after=(result.parsedLog||[]).filter(e=>e.type==='error');
      if(!result.success&&!after.length)throw Error('No reliable error location. Stopped.');
      const outcome=decideRound(list,after,n,c.budget,ctl.signal.aborted);
      if(outcome!=='continue'){record(outcome);break;}
      if(!c.auto||c.online){record('Review the next error separately.');break}
      list=after;
    }
   }catch(e){record(ctl.signal.aborted?'Cancelled':e.message)}
   finally{action.current=null;arm(false);lock.current=false;working(false)}
 }
 useEffect(()=>{
  if(!enabled||lock.current||!errors.length||last.current===logs)return;
  last.current=logs;onShow();start(false);
 },[enabled,logs]);
 function restore(){
  const u=undo.current;
  if(!u||active!==u.file||content!==u.expected||!editor.current?.applyRevision(u.file,u.expected,0,u.expected.length,u.original)){record('Undo blocked by later changes. Use the named checkpoint in History.');return}
  undo.current=null;record('Reverted all automatic edits.');
 }
 if(!expanded)return null;
 return <section className="fix-pane">
  <div className="fix-top"><b>Auto-fix compile errors</b><button title="Close repair options" onClick={collapse}><X size={15}/></button></div>
  <p>{project.name} · {online?provider+' / '+(model||'unverified')+' · included quota only':'Local syntax rules · no network'}</p>
  <label><input disabled={running} type="checkbox" checked={online} onChange={e=>send(e.target.checked)}/>Ask AI to verify the fix</label>
  <label><input disabled={running} type="checkbox" checked={auto} onChange={e=>apply(e.target.checked)}/>Apply safe corrections automatically</label>
  <label>Round limit <select disabled={running} value={budget} onChange={e=>setBudget(+e.target.value)}>{[1,2,3].map(i=><option key={i}>{i}</option>)}</select></label>
  <p>Only this project and the active .tex file. Fixes are restricted to known syntax typos. Saves a checkpoint. AI requires a separate preview for each send.</p>
  {online&&!ready&&<p role="alert">Unverified subscription or quota. AI sending blocked.</p>}
  {candidate&&online&&!pending&&<details><summary>Exact request</summary><pre>{candidate.prompt}</pre></details>}
  {pending&&<div><pre className="ai-diff">{online&&pending.prompt+'\n'}<span className="minus">− {pending.before}</span><span className="plus">+ {pending.after}</span></pre>
   <button className="ol-action" onClick={()=>start(true)}>{online?'Send for approval & apply':'Apply & recompile'}</button></div>}
  <div className="ai-actions">
   {enabled||running?<button onClick={cancel}>Cancel repair</button>:<button className="ol-action" disabled={online&&!ready} onClick={()=>{last.current=null;arm(true)}}>Enable for this project</button>}
   {undo.current&&<button disabled={running} onClick={restore}><RotateCcw size={14}/>Undo all</button>}
  </div>
  <p role="status">{status}</p>
  {!!journal.length&&<details><summary>Repair history ({journal.length})</summary>{journal.map((r,i)=><article key={i}>{r.when.slice(11,19)} UTC · {r.msg}{r.extra&&<pre>− {r.extra.before}{'\n'}+ {r.extra.after}{'\n'}{r.extra.checkpoint}</pre>}</article>)}</details>}
 </section>
}
