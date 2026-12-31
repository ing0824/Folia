// Modified by the Folia project, 2026-12-31. See CHANGES.
import React,{useState,useEffect,useRef} from 'react';
import {ShieldCheck,FolderOpen,Files,ChevronLeft,Lock} from 'lucide-react';
import api from '../../services/api.js';

export function FileAccess({endpoint,project,grant,change,expired,close}){
 const [select,setSelect]=useState(false),[data,load]=useState(null),[picked,pick]=useState(grant.files||[]);
 const [pending,wait]=useState(false),[error,tell]=useState(''),[query,filter]=useState('');
 const ref=useRef(null),lock=useRef(false);
 const provider=grant.provider==='codex'?'OpenAI · Codex':'Google · Gemini';
 useEffect(()=>{ref.current?.focus({preventScroll:true})},[]);
 async function request(action,mode){
  if(lock.current)return;
  lock.current=true;wait(true);tell('');
  try{
   const response=await api.post(endpoint+'/permission',{provider:grant.provider,revision:grant.revision,action,mode,files:mode==='some'?picked:[],explicit:action==='set'});
   const next=response.data.data;
   if(action==='set'){change(next);return}
   load(next);pick(old=>old.filter(p=>next.files.some(f=>f.name===p&&!f.reason)));setSelect(true);
  }catch(e){if(e.response?.status===403)expired();else tell('Cannot update permissions. Please reconnect.')}
  finally{lock.current=false;wait(false)}
 }
 return <section ref={ref} tabIndex={-1} aria-label="项目文件访问权限" role="dialog" className="file-access"
  onKeyDown={e=>{if(e.key==='Escape'&&!e.nativeEvent.isComposing&&!pending){e.preventDefault();e.stopPropagation();close()}}}>
  <div className="grant-title"><ShieldCheck size={18}/>项目文件访问权限</div>
  <strong>{project.name}</strong>
  <p>允许 Folia 为 {provider} 查阅哪些文件？只有你主动发送时，问题和相关正文、引用、错误行或 PDF 提取文字才可能发送给该服务商。不会一次上传整个文件夹。</p>
  {!select&&<>
   <button disabled={pending} onClick={()=>request('set','all')}><FolderOpen size={16}/>允许当前项目及其子文件夹</button>
   <button disabled={pending} onClick={()=>request('list')}><Files size={16}/>选择部分文件…</button>
  </>}
  {select&&data&&<>
   <button disabled={pending} onClick={()=>setSelect(false)}><ChevronLeft size={14}/>返回范围选择</button>
   <input type="search" placeholder="搜索项目内路径" value={query} onChange={e=>filter(e.target.value)}/>
   <div className="grant-files">
    {data.files.filter(f=>f.name.toLowerCase().includes(query.toLowerCase())).map(f=><label key={f.name}>
      <input type="checkbox" disabled={pending||!!f.reason} checked={picked.includes(f.name)} onChange={e=>pick(old=>e.target.checked?[...old,f.name]:old.filter(p=>p!==f.name))}/>
      <span>{f.name}</span></label>)}
    {!data.files.length&&<p>未发现可授权文件</p>}
   </div>
   {data.truncated&&<small>部分文件超出扫描上限。</small>}
   <button className="grant-apply" disabled={pending||!picked.length} onClick={()=>request('set','some')}>仅允许所选文件（{picked.length}）</button>
  </>}
  <button disabled={pending} onClick={()=>request('set','none')}><Lock size={15}/>{['some','all'].includes(grant.mode)?'撤销授权 · 仅发问题':'暂不允许 · 仅发问题'}</button>
  {grant.mode!=='ask'&&<button disabled={pending} onClick={close}>取消更改</button>}
  <small>仅此项目和此服务商，本次运行有效。授权只读，可随时更改。敏感文件、隐藏目录和链接除外。AI/ 资料仍需明确附加或点名检索。</small>
  {error&&<p role="alert">{error}</p>}
 </section>
}
