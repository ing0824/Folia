// Modified by the Folia project, 2026-12-31. See CHANGES.
import {FileAccess} from './FileAccess.jsx';
import {requestCheck,blocked} from './connection.js';
import {eligibleModels,defaultModel} from './providerMenu.js';
import {intent} from '../../../../shared/contextIntent.js';
import {Question,Review} from './Message.jsx';
import Answer from './Answer.jsx';
import ProjectFiles from './ProjectFiles.jsx';
import {FolderOpen} from 'lucide-react';

import {TextSelect,FileCode2,FileWarning,CircleOff,ClipboardPenLine} from 'lucide-react';


import {Terminal,Orbit} from 'lucide-react';
function Mark({name}){
 const Icon=name==='codex'?Terminal:Orbit;
 return <Icon className="vendor-logo" aria-hidden="true" size={17}/>;
}
import RepairPane from './RepairPane.jsx';
import {ArrowUp,Paperclip,SquarePen,SlidersHorizontal,Wrench,ChevronUp,Sparkles} from 'lucide-react';
// Folia 1.3 • 2026-12-30. Ephemeral context, no automatic calls, explicit apply.
import React,{useState,useRef,useEffect} from 'react';
import {X,Square,Send,Trash2,Copy,Plug,FileText,Check,Undo2,Plus,ChevronDown,ShieldCheck,Clipboard} from 'lucide-react';
import api from '../../services/api.js';
const providers={codex:'GPT · Codex',gemini:'Gemini · Antigravity'};
const contexts={project:'Current project',selection:'Selection',file:'Current file',errors:'Compiler errors',none:'No attachment'};
const costText='Only included usage. No API keys or credit fallback.';
function diff(before,after){
  const a=before.split('\n'),b=after.split('\n');
  let p=0,q=0;
  while(p<a.length&&p<b.length&&a[p]===b[p])p++;
  while(q<a.length-p&&q<b.length-p&&a[a.length-1-q]===b[b.length-1-q])q++;
  return {same:a.slice(Math.max(0,p-2),p),minus:a.slice(p,a.length-q),plus:b.slice(p,b.length-q),tail:q?a.slice(a.length-q,a.length-q+2):[],row:p+1};
}
export default function WritingPanel({saved,editor,active,content,logs,close,visible,loading,project,run,stopCompile,flush,openPanel}){
  const [confirmed,confirmBilling]=useState(false);
  const [drawer,panel]=useState('');
  const [width,setWidth]=useState(()=>Math.max(290,Math.min(480,Number(localStorage.getItem('folia.ai.width'))||338)));
  const [provider,choose]=useState('codex'),[model,setModel]=useState(''),[effort,setEffort]=useState('low');
  const [state,setState]=useState(null),[question,ask]=useState('');
  const scope=intent(question);
  const [access,grant]=useState(null),[permission,manage]=useState(false);
  const inputText=useRef(null);
  const scopeKey={provider,revision:access?.revision};
  const granted=access&&access.mode!=='ask'&&access.provider===provider;
  const permitted=path=>access?.mode==='all'||(access?.mode==='some'&&access.files.includes(path));
  const allowText=granted&&access.mode!=='none';
  function resetAccess(next){
    seq.current++;preview(null);pin([]);remember(false);indexed(null);expand(false);
    stage(null);editPaste(null);library(false);panel('');manage(false);attach(null);
    grant(next);tell('');
  }
  function expire(){
    if(control.current)stop();resetAccess(null);setState(null);setModel('');
    tell('Project access changed. Reconnect to choose permissions.');
  }
  function setAccess(next){
   if(!currentProject()||next.provider!==provider)return;
   if(control.current)stop();
   resetAccess(next);save(old=>old.filter(h=>h.provider!==provider));
  }
  const [attachment,attach]=useState(null),[history,save]=useState([]),[review,preview]=useState(null);
  const [proposal,stage]=useState(null),[paste,editPaste]=useState(null),[error,tell]=useState(''),[busy,setBusy]=useState(false);
  const [partial,stream]=useState(''),[applied,mark]=useState(null);
  const control=useRef(null),body=useRef(null);
  const input=useRef(null),[files,setFiles]=useState([]),[chosen,pin]=useState([]),[shelf,library]=useState(false);
  const drafts=useRef({}),composing=useRef(false);
  const attachToggle=useRef(null),modelToggle=useRef(null),providerToggle=useRef(null),float=useRef(null);
  useEffect(()=>{
    if(!visible){library(false);panel('');manage(false);preview(null);return}
    if(!shelf&&!['connection','model'].includes(drawer))return;
    const outside=e=>{
      if(float.current?.contains(e.target)||attachToggle.current?.contains(e.target)||modelToggle.current?.contains(e.target)||providerToggle.current?.contains(e.target))return;
      library(false);panel('')
    }
    const escape=e=>{
      if(e.key!=='Escape'||e.isComposing||e.keyCode===229)return
      e.stopPropagation();e.preventDefault();library(false);panel('')
      ;(drawer==='model'?modelToggle:drawer==='connection'?providerToggle:attachToggle).current?.focus({preventScroll:true})
    }
    const shut=()=>{library(false);panel('')}
    document.addEventListener('pointerdown',outside,true)
    window.addEventListener('keydown',escape,true)
    window.addEventListener('blur',shut)
    const host=parent!==window?parent.document:null
    host?.addEventListener('pointerdown',shut,true)
    return()=>{document.removeEventListener('pointerdown',outside,true);window.removeEventListener('keydown',escape,true);
      window.removeEventListener('blur',shut);host?.removeEventListener('pointerdown',shut,true)}
  },[shelf,visible,drawer])
  const [index,indexed]=useState(null),[show,expand]=useState(false);

  const [pendingQuestion,pending]=useState(null);
  const [includeLast,remember]=useState(false);
  const seq=useRef(0),initialized=useRef(false),id=project?.id;
  const endpoint='/assistant/'+id;
  const timeline=history.filter(h=>h.provider===provider&&h.revision===access?.revision);
  async function listFiles(){
    try{
      const rows=(await api.get(endpoint+'/materials')).data.data;
      if(id===live.current.id)setFiles(rows)
    }catch{setFiles([]);tell('AI folder unavailable. Check for links or name conflicts.')}
  }
  async function upload(list){
    if(!list.length||!currentProject())return;
    if(list.length+chosen.length>6||list.some(f=>f.size>12582912)){tell('Up to 6 files, 12 MiB each.');return}
    const c=start();if(!c)return;
    const form=new FormData();
    for(const file of list)form.append('files',file,encodeURIComponent(file.name));
    try{
     const {added,refused}=(await api.post(endpoint+'/materials',form,{headers:{'Content-Type':'multipart/form-data'},signal:c.signal})).data.data;
     if(control.current!==c||!currentProject())return;
     preview(null);
     pin(old=>[...old,...added.filter(f=>f.kind!=='Too large'&&permitted('AI/'+f.name))]);
     await listFiles();
     tell([added.length?'Saved in AI/ · '+added.length:'',added.some(f=>!permitted('AI/'+f.name))?'Not attached. Choose file access first.':'',refused?'Rejected · '+refused+' (format or privacy)':'',added.some(f=>f.kind==='Too large')?'Over 24 KiB · not attached':''].filter(Boolean).join(' · '));
    }catch{if(!c.signal.aborted)tell('Could not save attachments. Check file limits and AI/.')}
    finally{finish(c)}
  }
  async function saveReply(ref){
    const c=start();if(!c)return;
    try{
     const file=(await api.post(endpoint+'/save-reply',{ref,explicit:true,...scopeKey},{signal:c.signal})).data.data;
     if(control.current!==c)return;
     await listFiles();tell('Saved · AI/'+file.name);
    }catch{if(!c.signal.aborted)tell('Could not save this reply. Local replies expire after one hour.')}
    finally{finish(c)}
  }
  function reuse(file){
    if(busy)return;
    preview(null);
    if(chosen.some(f=>f.name===file.name)){pin(old=>old.filter(f=>f.name!==file.name));tell('Detached. Saved copy remains in AI/.');return}
    if(!permitted('AI/'+file.name)){manage(true);library(false);tell('Grant access to this material first.');return}
    if(chosen.length>=6){tell('Up to 6 attachments.');return}
    pin(old=>[...old,file]);tell('');
  }
  const live=useRef(null);live.current={active,content,id,loading,logs,saved,scope,question};
  function currentProject(){return !window.frameElement||window.frameElement.getAttribute('aria-hidden')==='false'}

  async function refresh(reset=false){
   if(!id||!currentProject()||control.current||!granted)return;
   const n=++seq.current;
   preview(null);
   try{
    const data=(await api.post(endpoint+'/index',scopeKey)).data.data;
    if(n!==seq.current||data.id!==live.current.id||!currentProject())return;
    initialized.current=true;indexed(data);
    tell('');
   }catch{if(n===seq.current)expire()}
  }
  useEffect(()=>{
   if(!id||!visible)return;
   const frame=window.frameElement;
   function focus(){
    if(currentProject()){if(granted)refresh();return}
    seq.current++;preview(null);library(false);panel('');manage(false);if(control.current)stop();
   }
   const observer=new MutationObserver(focus);
   if(frame)observer.observe(frame,{attributes:true,attributeFilter:['aria-hidden']});
   focus();
   return()=>{observer.disconnect();seq.current++}
  },[id,visible,project?.name,access?.revision]);
  useEffect(()=>{preview(null);stage(null);},[active,content]);
  function safe(a){
   const v=live.current;
   if(!currentProject()||v.loading||!v.saved()||a.id!==v.id||a.active!==v.active||a.content!==v.content||a.scope==='errors'&&a.logs!==v.logs)
     throw Error('The project changed or has pending saves. Wait until saved and review again.');
  }


  const options=eligibleModels(state),current=options.find(m=>m.id===model);
  function start(){
    if(control.current)return null;
    const c=new AbortController(); control.current=c;setBusy(true);tell('');return c
  }
  function finish(c){if(control.current===c){control.current=null;setBusy(false)}}
  function stop(){const q=control.current?.turn;if(q)ask(value=>value||q);pending(null);const check=control.current?.check;control.current?.abort();control.current=null;stream('');setBusy(false);if(check){setState(blocked('check/cancelled','Cancelled. No automatic retry.'));setModel('');tell('')}else tell('Stopped. No automatic retry.')}
  useEffect(()=>()=>control.current?.abort(),[]);
  useEffect(()=>{
    const cancel=e=>{
     if(e.key!=='Escape'||e.isComposing||e.keyCode===229||!control.current?.turn||!currentProject())return;
     e.preventDefault();e.stopPropagation();stop();
    };
    window.addEventListener('keydown',cancel,true);return()=>window.removeEventListener('keydown',cancel,true)
  },[]);
  useEffect(()=>{
   if(!visible)return;
   const el=body.current;
   if(!el)return;
   if(proposal||paste!==null){el.scrollTop=el.scrollHeight;return}
   const turn=el.lastElementChild;
   if(turn)el.scrollTop+=turn.getBoundingClientRect().top-el.getBoundingClientRect().top-10;
  },[history,pendingQuestion,review,proposal,visible,paste,provider]);
  function clear(){
    if(control.current)stop();save(old=>old.filter(h=>h.provider!==provider));pin([]);library(false);preview(null);ask('');attach(null);stage(null);editPaste(null);mark(null);tell('');stream('');remember(false);refresh(true);
  }
  function selectProvider(p){
    if(busy||provider===p)return
    resetAccess(null);panel('connection');drafts.current[provider]=question;pin([]);remember(false);ask(drafts.current[p]||'');stage(null);editPaste(null);mark(null);library(false);confirmBilling(false);choose(p);setState(null);setModel('');setEffort('low');preview(null);tell('')
  }
  function setChoice(m,list=options){
    setModel(m); const choices=list.find(v=>v.id===m)?.efforts||[];
    setEffort(['low','medium','high'].find(e=>choices.includes(e))||'');
  }
  async function connect(){
    const c=start();if(!c)return;
    c.check=true;
    setState(blocked('checking','Checking this local subscription…'));preview(null);
    try{
      const result=await requestCheck(api,provider,confirmed,c.signal,model,id);
      if(!result||control.current!==c||c.signal.aborted)return;
      setState(result.status)
      if(result.status.ready&&result.choice&&result.access?.revision&&result.access.provider===provider){
        setChoice(result.choice.id,result.status.models);
        resetAccess(result.access);manage(['ask','none'].includes(result.access.mode));
      }else{setModel('');grant(null);manage(false);panel('connection')}
    }finally{finish(c)}
  }
  const diag=state?.phase&&state.phase!=='verified'&&state.phase!=='checking'?
    'Folia · '+provider+' · '+state.phase+' · sending off':'';
  function capture(which=scope){
    if(which==='project')return null;
    if(which==='none')return null;
    if(which==='errors'){
      const text=logs.filter(l=>l.type==='error').map(l=>[l.file,l.line,l.message].filter(Boolean).join(' ')).join('\n');
      if(!text)throw Error('There are no compiler errors to attach.');
      return {text,title:'Compiler errors',source:false,errors:logs.filter(l=>l.type==='error').map(l=>({file:l.file||active,line:Number(l.line),message:String(l.message||'')}))};
    }
    const sel=editor.current?.getSelection();
    if(loading||!sel||sel.file!==active)throw Error('Wait for a text file to finish opening.');
    if(which==='selection'&&!sel.text)throw Error('No selection. Select text first. No other files were added.');
    const entry=which==='file'?{file:active,from:0,to:content.length,text:content}:sel;
    return {...entry,source:true,title:contexts[which]+' · '+active,expected:content};
  }
  function canSend(){
    if(!state?.ready||!current?.efforts.includes(effort)||provider==='codex'&&!confirmed){
      library(false);panel('connection');tell('Connect and verify an included plan before sending.');return false;
    }
    return true;
  }
  async function draft(direct=true){
    if(control.current||permission||composing.current||!question.trim())return;
    if(!canSend())return;
    if(!granted){manage(true);return}
    if(access.mode==='none'&&(!['project','none'].includes(scope)||chosen.length)){manage(true);return}
    if(['file','selection'].includes(scope)&&!permitted(active)){manage(true);return}
    if(direct&&review)return send(review);
    library(false);panel('');
    const c=start();if(!c)return;
    seq.current++;
    try{
      if(!question.trim())throw Error('Enter an instruction.');
      if(!project?.id)throw Error('Wait for the project to finish opening.');

      if(scope==='ambiguous')throw Error('请明确指定一个范围，如“只看选区”“只看当前文件”或“看编译报错”。尚未发送。');
      if(scope!=='project'&&(chosen.length||includeLast))throw Error('Detach files and uncheck Last turn before using a restricted scope.');
      const target=capture(scope);
      const origin=live.current;
      if(direct)beginTurn(c,question);
      await flush?.();
      if(c.signal.aborted||control.current!==c)return;
      safe(origin);
      if(target?.source&&(target.file!==active||target.expected!==content))throw Error('The file changed. Reattach the current text.');
      const last=timeline.at(-1);
      const params={...scopeKey,active,version:index?.version,scope,question,materials:chosen.map(({name,version})=>({name,version})),files:target?.source?[target.file]:[],
        extra:target?scope==='errors'?{errors:target.errors}:{text:target.text,file:target.file,from:target.from,to:target.to}:null,
        previous:includeLast&&last?last.ref:''};
      if(includeLast&&last&&(last.q.length+last.answer.length+1)>4500)throw Error('Previous turn exceeds 4,500 characters. Uncheck it to continue.');
      const latest=(await api.post(endpoint+'/index',scopeKey,{signal:c.signal})).data.data;
      if(control.current!==c)return;
      safe(origin);
      indexed(latest);params.version=latest.version;
      const result=(await api.post(endpoint+'/review',params,{signal:c.signal})).data.data;
      safe(origin);
      if(control.current!==c)return;
      library(false);expand(false);
      const prepared={...result,params,c:target,origin,provider,model,effort};
      if(direct)await transmit(prepared,c);
      else{preview(prepared);tell('')}
    }catch(e){
      if(!c.signal.aborted){
        if(e.response?.status===403)expire();
        else{if(c.turn)ask(value=>value||c.turn);tell(e.response?.data?.message||e.message)}
      }
    }finally{if(control.current===c)pending(null);finish(c)}
  }
  function beginTurn(c,q){
   c.turn=q;pending(q);ask('');preview(null);pin([]);remember(false);
   requestAnimationFrame(()=>{if(currentProject())inputText.current?.focus({preventScroll:true})})
  }
  async function send(prepared){
    if(!prepared||control.current||!canSend())return;
    const c=start();if(!c)return;
    await transmit(prepared,c);
  }
  async function transmit(review,c){
    try{
      if(review.provider!==provider||review.model!==model||review.effort!==effort)throw Error('Model changed. Send again.');
      safe(review.origin);
      if(review.params.scope==='selection'){
        const now=editor.current?.getSelection();
        if(now?.file!==review.c.file||now?.from!==review.c.from||now?.to!==review.c.to||now?.text!==review.c.text){preview(null);throw Error('Selection changed. Review it again.')}
      }
      if(!c.turn)beginTurn(c,review.params.question);
      const resp=await fetch('/api'+endpoint+'/send',{method:'POST',signal:c.signal,headers:{'X-TexOwl':'1','Content-Type':'application/json'},
        body:JSON.stringify({...review.params,message:review.message,provider,model,effort,noAutoReload:confirmed,explicit:true})});
      if(!resp.ok){
        preview(null);
        if(resp.status===403){setState(null);setModel('');throw Error('Subscription authorization required. No retry.')}
        throw Error(resp.status===409?'Project changed or another turn is active. Check files before trying again.':'Local request failed. No automatic retry.');
      }
      const reader=resp.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer='',answer='',ref='';
      for(;;){
        const {done,value}=await reader.read();if(done)break;buffer+=value;
        if(c.signal.aborted||control.current!==c)return;
        let line;
        while((line=buffer.indexOf('\n'))>=0){
          const frame=JSON.parse(buffer.slice(0,line));buffer=buffer.slice(line+1);
          if(frame.error){if(!frame.error.includes('selection changed')){setState(null);setModel('')}throw Error(frame.error)}
          if(frame.delta)stream(old=>old+frame.delta);
          if(frame.answer){answer=frame.answer;ref=frame.saveRef}
        }
      }
      if(!answer||c.signal.aborted||c!==control.current)return;
      const editTarget=review.c?.source&&/^```(?:tex|latex)\r?\n(?:(?!```)[\s\S])+\n```\s*$/i.test(answer)?review.c:null;
      save(old=>[...old,{q:review.params.question,answer,c:editTarget,ref,provider,revision:review.params.revision,sources:review.sources}]);preview(null);attach(null);
    }catch(e){if(!c.signal.aborted){if(c.turn)ask(value=>value||c.turn);tell(e.message||'Stopped. No retry.')}}
    finally{if(control.current===c){pending(null);stream('')}finish(c)}
  }
  function propose(next,ctx){
    try{
      const target=ctx||capture('selection');if(!target?.source)throw Error('Select a source range for replacement.');
      if(!next?.trim()||next===target.text)throw Error('There is no proposed change.');
      if(target.expected!==content||target.file!==active)throw Error('The source changed. Select it again.');
      const clean=next.replace(/^```(?:tex|latex)?\r?\n([\s\S]*)\n```\s*$/,'$1');
      stage({ctx:target,after:clean,changes:diff(target.text,clean)});editPaste(null);preview(null);tell('');
    }catch(e){tell(e.message)}
  }
  function accept(){
    const {ctx,after}=proposal;
    if(!editor.current?.applyRevision(ctx.file,ctx.expected,ctx.from,ctx.to,after)){tell('The active document changed. Reject and create a new diff.');return}
    mark({file:ctx.file,expected:ctx.expected.slice(0,ctx.from)+after+ctx.expected.slice(ctx.to)});
    stage(null);attach(null);tell('Change applied to the editor. Undo is available.');
  }
  function resize(e){
    const startX=e.clientX,prev=width,el=e.currentTarget;el.setPointerCapture(e.pointerId);
    el.onpointermove=event=>{const value=Math.max(290,Math.min(530,prev+startX-event.clientX,window.innerWidth*.41));setWidth(value);localStorage.setItem('folia.ai.width',String(value))};
    el.onlostpointercapture=()=>{el.onpointermove=null};
  }
  const toggle=key=>{library(false);panel(v=>v===key?'':key)};
  return <aside style={{width,display:visible?"flex":"none"}} className="folio-ai" aria-label="Writing assistant">
    <div className="ai-resize" role="separator" aria-label="Resize assistant" onPointerDown={resize}/>
    <header><b>Chat</b>
      <button disabled={busy} title="New chat" onClick={()=>{clear();panel('');expand(false)}}><SquarePen size={16}/></button>
      <button disabled={busy} title="Auto-fix compile errors" aria-pressed={drawer==='fix'} onClick={()=>toggle('fix')}><Wrench size={15}/></button>
      <button title="Paste edit" disabled={busy} onClick={()=>{editPaste('');stage(null);preview(null);panel('');library(false)}}><ClipboardPenLine size={15}/></button>
      <button disabled={busy} ref={providerToggle} className="connect-status" title="Connections and subscription" aria-expanded={drawer==='connection'} onClick={()=>toggle('connection')}>
        <Plug size={14}/>{state?.ready?'Connected':busy?'Working…':diag?'Retry':state?.connected?'Check plan':'Connect'}<ChevronDown size={12}/>
      </button>
      <button title="Close assistant" onClick={()=>{if(busy)stop();close()}}><X size={16}/></button>
    </header>
    {state?.ready&&access&&<button className="grant-link" title="Manage project access" onClick={()=>{panel('');library(false);manage(true)}}><ShieldCheck size={14}/><span>{access.mode==='all'?'当前项目 · 只读':access.mode==='some'?'所选文件 · '+access.files.length:access.mode==='none'?'仅发问题 · 无文件权限':'选择项目权限'}</span><SlidersHorizontal size={14}/></button>}
    {permission&&access&&<FileAccess key={"access-"+access.revision} endpoint={endpoint} project={project} grant={access} change={setAccess} expired={expire} close={()=>manage(false)}/>}
    {granted&&allowText&&<ProjectFiles {...{index,active,project,show,busy,scope}} toggle={()=>{expand(v=>!v);if(!show)refresh(!index)}} reload={()=>refresh(!index)} />}
    {drawer==='connection'&&<section ref={float} className="engine-menu connection-upper" aria-label="Provider connections">
     <h3>Connections</h3>
     <div className="provider-buttons">{['codex','gemini'].map(k=><button key={k} type="button" disabled={busy} aria-pressed={k===provider} onClick={()=>{if(!busy)selectProvider(k)}}>
       <Mark name={k}/>{k==='codex'?'Codex':'Gemini'}{provider===k&&<Check size={14}/>}</button>)}</div>
     <p>{provider==='codex'?'ChatGPT personal plan · Codex CLI':'Google AI plan · Antigravity CLI'}</p>
     <p role="status">{state?.reason||'Not verified. Checking uses the official local client and sends no document.'}</p>
     {provider==='codex'&&state?.connected&&<label className="billing-consent"><input type="checkbox" disabled={busy} checked={confirmed} onChange={e=>{confirmBilling(e.target.checked);setState(v=>({...v,ready:false,phase:'policy/recheck',models:[],reason:'Check again to validate your plan.'}));setModel('');preview(null)}}/> I verified my personal account has automatic reload off.</label>}
     {diag&&<div className="diagnostic"><code>{diag}</code><button type="button" title="Copy status without personal details" onClick={async e=>{const b=e.currentTarget;try{await navigator.clipboard.writeText(diag);b.textContent='Copied'}catch{b.textContent='Select text'}}}>Copy</button></div>}
     <small>Included quota only. No API keys or credit fallback.</small>
     <button className="check-plan" type="button" onClick={connect} disabled={busy}><Plug size={15}/>{busy?'Checking…':diag?'Retry check':'Check subscription'}</button>
    </section>}
    {project&&<RepairPane key={"repair-"+(access?.revision||provider)} revision={access?.revision} {...{project,logs,content,active,editor,run,model,effort,provider,stopCompile,flush}} confirmed={confirmed} ready={!!state?.ready&&!!allowText&&permitted(active)}
       expanded={drawer==='fix'} onShow={()=>{panel('fix');openPanel()}} collapse={()=>panel('')}/>}
    <div className="ai-messages" ref={body} style={{display:drawer==='fix'?'none':undefined}}>
      {!timeline.length&&!review&&!proposal&&paste===null&&pendingQuestion===null&&<div className="chat-empty"><Sparkles size={24}/><b>Ask about this manuscript</b><small>{allowText?'Enter sends with matching project excerpts.':state?.ready?'Only your message will be sent.':'Connect a plan to start.'}<br/>Shift + Enter adds a line.</small></div>}
      {timeline.map(({q,answer,c,ref,sources},i)=><article className="chat-turn" key={ref||i}><Question text={q}/><Answer raw={answer}/>{sources?.length>0&&<details className="used-sources"><summary>Sources · {sources.length}</summary>{sources.map((item,k)=><small key={k}>{item.path} {item.start?'L'+item.start+'–'+item.end:item.contents||'Metadata only'} · {item.why}{item.partial?' · clipped':''}</small>)}</details>}{ref&&<button className="save-reply" disabled={busy} onClick={()=>saveReply(ref)}><FolderOpen size={13}/>Save reply to AI/</button>}{c&&<button onClick={()=>propose(answer,c)}>Preview code replacement</button>}</article>)}
      {pendingQuestion!==null&&<article className="chat-turn streaming"><Question text={pendingQuestion}/>{partial&&<Answer raw={partial} partial/>}</article>}
      {review&&!pendingQuestion&&<Review review={review} busy={busy} scopeName={contexts[review.params.scope]} back={()=>preview(null)} confirm={()=>send(review)} />}
      {paste!==null&&<article><b>Compare locally</b><textarea aria-label="Replacement text" placeholder="Paste proposed replacement" rows={6} value={paste} onChange={e=>editPaste(e.target.value)}/><div className="ai-actions"><button onClick={()=>editPaste(null)}>Cancel</button><button onClick={()=>propose(paste,attachment)}>Show diff</button></div></article>}
      {proposal&&<article><b>{proposal.ctx.title}</b><p>Changes from line {proposal.changes.row} within this range</p>
        <pre className="ai-diff">{['same','minus','plus','tail'].map(k=>proposal.changes[k].map((l,i)=><span className={k} key={k+i}>{k==='plus'?'+ ':k==='minus'?'− ':'  '}{l}{'\n'}</span>))}</pre>
        <div className="ai-actions"><button onClick={()=>{stage(null);tell('Rejected. Source unchanged.')}}>Reject</button><button className="ol-action" onClick={accept}><Check size={15}/>Accept</button></div></article>}
      {applied&&<button disabled={applied.file!==active||applied.expected!==content} onClick={()=>{editor.current?.runCommand('undo');mark(null);tell('Undo requested.')}}><Undo2 size={15}/>Undo accepted change</button>}
    </div>
    {error&&<p role="status" className="ai-status">{error}</p>}

    {drawer!=='fix'&&!review&&<div className="compose-shell">
      {shelf&&<div className="engine-menu saved-files" ref={float}>
        <h3>AI/ · {project?.name}</h3>
        <p>Local copies shared by assistants. Only chosen items or explicit material searches add content.</p>
        {!files.length&&<small>No saved files yet.</small>}
        {files.map(f=><button key={f.name} title={f.name} disabled={busy||f.kind==='Too large'} onClick={()=>reuse(f)} aria-pressed={chosen.some(x=>x.name===f.name)}><span>{f.name}</span><small>{f.kind}</small>{chosen.some(x=>x.name===f.name)&&<Check size={14}/>}</button>)}
        <button onClick={()=>library(false)}>Done</button>
      </div>}
      {drawer==='model'&&<section ref={float} className="engine-menu" aria-label="Verified models">
        <h3>Models</h3>
        {!!options.length&&<small>{providers[provider]} · Included usage</small>}
        {options.map(m=><button type="button" key={m.id} aria-pressed={m.id===model} disabled={busy}
         onClick={()=>{if(m.id!==model){setChoice(m.id);preview(null)}panel('');modelToggle.current?.focus({preventScroll:true})}}>
          <Mark name={provider}/><span>{m.id}</span>{model===m.id&&<Check size={16}/>}</button>)}
        {!options.length&&<p>No verified models. Connect a subscription to see available models.</p>}
        <button className="go-connect" type="button" onClick={()=>panel('connection')}><Plug size={15}/>Manage connections</button>
      </section>}
      <div className="composer">
        {!!chosen.length&&<div className="attachment-list">{chosen.map(f=><button key={f.name} disabled={busy} title={'Detach '+f.name+' · saved in AI/'} onClick={()=>reuse(f)}><Paperclip size={12}/><span>{f.name}</span><small>{f.kind}</small><X size={13}/></button>)}</div>}
        <div className="scope-meter"><button title="Inspect local sources without sending" disabled={busy||!question.trim()} onClick={()=>draft(false)}><TextSelect size={13}/>Sources</button>{allowText&&!!timeline.length&&<label><input type="checkbox" checked={includeLast} disabled={busy} onChange={e=>{remember(e.target.checked);preview(null)}}/>Last turn</label>}</div>
        <textarea ref={inputText} placeholder="Ask Folia…" value={question} aria-label="Ask Folia" onChange={e=>{ask(e.target.value);if(review)preview(null)}}
         onCompositionStart={()=>{composing.current=true}} onCompositionEnd={()=>{composing.current=false}}
         onKeyDown={e=>{
          if(e.key!=='Enter'||e.shiftKey||e.altKey||e.metaKey||e.ctrlKey||e.nativeEvent.isComposing||e.keyCode===229||composing.current)return;
          e.preventDefault();e.stopPropagation();
          if(!e.repeat&&!busy&&!control.current)draft();
         }} rows={3}/>
        <div className="compose-row">
          <input hidden type="file" multiple ref={input} accept=".zip,.pdf,.png,.jpg,.jpeg,.gif,.webp,.bmp,.tif,.tiff,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.odt,.rtf,.md,.txt,.tex,.bib,.cls,.sty,.bst,.tsv,.csv" onChange={e=>{const list=[...e.target.files];e.target.value='';upload(list)}}/>
          <button type="button" disabled={busy} title="Add attachments" onClick={()=>{panel('');library(false);input.current.click()}}><Plus size={18}/></button>
          <button type="button" ref={attachToggle} className="saved-open" disabled={busy} title="Saved files in AI/" aria-expanded={shelf} onClick={()=>{panel('');if(!shelf)listFiles();library(v=>!v)}}><FolderOpen size={15}/>AI/</button>
          <button type="button" disabled={busy} ref={modelToggle} className="compose-model" aria-expanded={drawer==='model'} title={current?.id||'Choose a model'} onClick={()=>toggle('model')}>{current?<Mark name={provider}/>:<Sparkles size={14}/>}<span>{current?.id||'Choose model'}</span><ChevronDown size={12}/></button>
          <select title="Reasoning effort" aria-label="Effort" disabled={!current||busy} value={effort} onChange={e=>{setEffort(e.target.value);preview(null)}}>{!current&&<option>Effort</option>}{current?.efforts.map(e=><option key={e}>{e}</option>)}</select>
          {busy?<button className="send-circle cancel-turn" onMouseDown={e=>e.preventDefault()} onClick={stop} aria-label="Cancel response" title="Cancel response (Esc)"><Square size={12} fill="currentColor"/></button>:<button type="button" className="send-circle" onMouseDown={e=>e.preventDefault()} onClick={()=>draft()} aria-label="Send" title="Send (Enter)" disabled={!question.trim()}><ArrowUp size={17}/></button>}
        </div>
      </div>
    </div>}
  </aside>
}
