// Modified by the Folia project, 2026-12-31. See CHANGES.
import React from 'react';
import {FolderOpen,ChevronDown,RefreshCw,FileText,Image as ImageIcon} from 'lucide-react';
const kib=n=>n>1023?(n/1024).toFixed(1)+' KiB':n+' B';
export default function ProjectFiles({index,active,project,show,toggle,reload,busy,scope,setScope}){
 const readable=index?.files.filter(f=>f.included&&!f.asset).length||0;
 return <div className="project-chat-scope">
 <div className="scope-actions">
  <button type="button" aria-expanded={show} disabled={busy} onClick={toggle} title="Project files and context">
   <FolderOpen size={15}/><span><b>{project?.name}</b><small title={index?.root}>{index?.root||'Reading local folder…'}</small></span><ChevronDown size={14}/>
  </button>
  <button disabled={busy} title="Refresh project" onClick={reload}><RefreshCw size={14}/></button>
 </div>
 {show&&index&&<div className="scope-index">
  <div className="scope-tools"><b>Read-only search</b><small>{readable} text files</small></div>
  {index.files.map(f=><div key={f.name} title={f.name} className={'searchable-file '+(f.reason?'omitted':'')}>
   {f.asset?<ImageIcon size={14}/>:<FileText size={14}/>}<span>{f.name}</span><small>{f.reason||(f.asset?'Name + size':'Searchable')+' · '+kib(f.size)}</small></div>)}
  {index.missing.map(p=><small key={p}>Missing · {p}</small>)}
  <small>{index.omitted} protected or unsupported{index.truncated?' · Partial index (scan limit)':''}</small>
  <small>Auto search · up to 10 excerpts / 10 KiB. Index limit 1 MiB per file, 4 MiB per project.</small>

 </div>}
 </div>
}
