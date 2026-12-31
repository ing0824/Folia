// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.4 • 2026-12-30
/* Folia local edition · modified 2026-12-30 */
// Folia 1.3 • 2026-12-30. Only directory records are returned to this picker.
import React,{useState,useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import {FolderOpen,Folder,FolderPlus,ChevronRight,ArrowUp,Search,X,Check,Home} from 'lucide-react';
import api from '../../services/api.js';
export function reveal(folder){window.webkit.messageHandlers.reveal.postMessage(folder)}
export function FolderPicker({value='',onPick,close,openProject=false,moving=false}){
  const [listing,set]=useState(null),[selected,select]=useState(null),[error,fail]=useState(''),[query,search]=useState(''),[newName,name]=useState(null);
  const epoch=useRef(0);
  const load=async path=>{
    const n=++epoch.current;fail('');
    try {const {data}=await api.get('/library',{params:{path}});
      if(n===epoch.current){set(data.data);select(null);search('');name(null)}
    } catch(e){fail(e.response?.data?.message||'Unable to read the project library.')}
  };
  useEffect(()=>{load(value||'');const esc=e=>{if(e.key==='Escape'){e.stopImmediatePropagation();close()}};
    window.addEventListener('keydown',esc,true);return()=>window.removeEventListener('keydown',esc,true)},[]);
  const create=async()=>{
    try{const {data}=await api.post('/library/new',{parent:listing.relative,name:newName});set(data.data);select(null);name(null);fail('');search('')}
    catch(e){fail(e.response?.data?.message||'Unable to create folder.')}
  };
  const choose=async()=>{
    const path=selected?.relative??listing?.relative??'';
    try{
      if(openProject){const {data}=await api.post('/library/open',{path});onPick(data.data);}
      else onPick(path);
      close();
    }catch(e){fail(e.response?.data?.message||'Unable to open project.')}
  };
  const visible=listing?.folders.filter(f=>openProject||!f.project).filter(f=>f.name.toLowerCase().includes(query.trim().toLowerCase()))||[];
  return createPortal(<div className="dirs-shade" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}>
    <section role="dialog" aria-modal="true" aria-label="Select folder" className="dirs-picker">
      <header><FolderOpen size={20}/><b>{openProject?'Open project folder':moving?'Move to folder':'Choose parent folder'}</b><button aria-label="Close picker" onClick={close}><X size={18}/></button></header>
      <div className="dirs-tools"><button aria-label="Folia root" onClick={()=>load('')}><Home size={17}/></button>
        <button title="Parent folder" disabled={listing?.parent==null} onClick={()=>load(listing.parent)}><ArrowUp size={17}/></button>
        <span title={listing?.path}>{listing?.path||'Library'}</span>
        <button title="New folder" aria-label="New folder" disabled={!listing} onClick={()=>name('')}><FolderPlus size={18}/></button>
      </div>
      <label className="dirs-filter"><Search size={16}/><input autoFocus type="search" placeholder="Search folders" value={query} onChange={e=>{search(e.target.value);select(null)}}/></label>
      {newName!==null&&<div className="dirs-tools"><input autoFocus value={newName} onChange={e=>name(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&newName.trim())create()}} placeholder="Folder name"/><button disabled={!newName.trim()} onClick={create}>Create folder</button><button onClick={()=>name(null)}>Cancel</button></div>}
      <div className="dirs-list">{visible.map(f=><div key={f.relative} data-current={selected?.relative===f.relative}>
        <button disabled={!!f.project&&!openProject} aria-pressed={selected?.relative===f.relative} onClick={()=>{select(f);fail('')}} onDoubleClick={()=>{if(!f.project)load(f.relative)}}><Folder size={18}/><span>{f.name}</span>{f.project&&<small>Project</small>}{selected===f&&<Check size={16}/>}</button>
        {!f.project&&<button title={'Browse '+f.name} onClick={()=>load(f.relative)}><ChevronRight size={17}/></button>}
      </div>)}
      {!visible.length&&<p className="text-muted text-sm p-5">{listing?'No folders here.':error?'Choose the root to retry.':'Loading folders…'}</p>}</div>
      {error&&<p role="alert" className="text-danger">{error}</p>}
      <footer><small>{openProject?'Managed folders only. External projects are imported as copies.':moving?'The whole manuscript moves. No folders will be merged.':'A new directory will be created here. Existing folders are never replaced.'}</small>
        <button onClick={close}>Cancel</button><button className="ol-action" disabled={!listing||(openProject&&!selected&&!listing?.relative)||newName!==null} onClick={choose}>{openProject?'Open folder':moving?'Move here':'Choose'}</button></footer>
    </section>
  </div>,document.body)
}
export function Location({value,onChange}){
  const [show,set]=useState(false);
  return <div className="mt-4"><span className="text-xs text-muted font-semibold">Save inside</span>
    <button className="ol-loc" onClick={()=>set(true)}><Folder size={17}/><span>Library{value?'/'+value:''}</span><ChevronRight size={15}/></button>
    {show&&<FolderPicker value={value} onPick={onChange} close={()=>set(false)}/>}</div>
}
