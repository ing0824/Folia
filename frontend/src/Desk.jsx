// Modified by the Folia project, 2026-12-31. See CHANGES.
import usePaperMove from './usePaperMove.js';
import FolderTree,{saveFolder,readFolder} from './FolderTree.jsx';
// Folia 1.4 • 2026-12-30. Each tab owns an independent same-origin editor document.
import React,{useEffect,useRef,useState} from 'react';
import {useLocation,useNavigate} from 'react-router-dom';
import {Plus,X,PanelLeft,House,Folder,ChevronRight,ArrowDownAZ,Search,Filter,FilePlus2,FolderOpen,FolderInput,Archive} from 'lucide-react';
import api from './services/api.js';
import './desk.css';

const storage='folia.projectTabs.14';
const projectAt=p=>p.match(/^\/app\/editor\/([a-z0-9-]+)$/i)?.[1];
function projectKey(e){
  if(!e.metaKey||e.altKey)return '';
  if(e.shiftKey&&e.code==='KeyW')return 'close';
  if(e.shiftKey&&e.code==='KeyP')return 'picker';
  if(e.shiftKey&&e.code==='KeyT')return 'new';
  if(!e.shiftKey&&e.code==='KeyT')return 'new';
  if(!e.shiftKey&&/^Digit[1-9]$/.test(e.code))return e.code.slice(5);
  if(e.altKey||!e.shiftKey)return '';
  return e.code==='Period'?'next':e.code==='Comma'?'prev':'';
}
export function useChildKeys(){
 useEffect(()=>{
   if(window===window.top)return;
   const link=e=>{
     const a=e.target.closest('a[href^="/app/"]');
     if(!a)return;
     e.preventDefault();e.stopPropagation();
     window.parent.postMessage({folio:'go',path:a.pathname},location.origin);
   };
   const key=e=>{const k=projectKey(e);if(k){e.stopPropagation();e.preventDefault();window.parent.postMessage({folio:'key',key:k},location.origin)}};
   document.addEventListener('click',link,true);window.addEventListener('keydown',key,true);
   return()=>{document.removeEventListener('click',link,true);window.removeEventListener('keydown',key,true)};
 },[]);
}
export const ProjectsContext=React.createContext(null);
export function LibraryTree(){
 const d=React.useContext(ProjectsContext);
 return d?<FolderTree desk={d}/>:null;
}
export function Desk({children}){
 const loc=useLocation(),navigate=useNavigate(),projectId=projectAt(loc.pathname);
 const [items,setItems]=useState([]),[tabs,setTabs]=useState([]),[loaded,ready]=useState(false),[drawer,show]=useState(false),[error,warn]=useState('');
 const frames=useRef(new Map()),drag=useRef(null),restored=useRef(false),last=useRef(null);
 const current=projectId||null;
 const [folder,setFolder]=useState(readFolder);
 const [tree,setTree]=useState({folders:[],found:[]});
 const generation=useRef(0);
 function selectFolder(next){
   saveFolder(next);setFolder(next);
   window.dispatchEvent(new Event('folia:folder'));
   if(!current&&loc.pathname!=='/app/projects')navigate('/app/projects');
 }
 async function visit(p){
   if(!(await flush(current)))return;
   try{
    if(p.unregistered){
      p=(await api.post('/library/open',{path:p.relative})).data.data;
      await refresh();
    }
    navigate('/app/editor/'+p.id);
   }catch(e){warn(e.response?.data?.message||'Could not open this folder.')}
 }

 const refresh=async()=>{
   try{
    const gen=++generation.current;
    const [response,index]=await Promise.all([api.get('/projects'),api.get('/library/tree').catch(()=>null)]);
    if(gen!==generation.current)return;
    const ps=response.data.data||[];
    setItems(ps);
    if(index){
      const t=index.data.data;setTree(t);
      const active=readFolder();
      if(active&&!t.folders.includes(active)&&!t.partial){saveFolder('');setFolder('')}
    }else warn('Could not read folders. Check Documents access.');
    const valid=id=>ps.some(p=>p.id===id);
    if(!restored.current){
      restored.current=true;
      let state;try{state=JSON.parse(localStorage.getItem(storage))}catch{}
      const ids=Array.isArray(state?.tabs)?state.tabs.filter(valid):[];
      const chosen=projectId||(loc.pathname==='/app/projects'&&valid(state?.active)?state.active:null);
      setTabs([...new Set([...ids,...(chosen?[chosen]:[])])]);ready(true);
      if(chosen&&chosen!==projectId)navigate('/app/editor/'+chosen,{replace:true});
    }else setTabs(t=>t.filter(valid));
   }catch{warn('Could not load local projects.')}
 };
 useEffect(()=>{
  const refocus=()=>{if(!current)refresh()};
  refresh();window.addEventListener('folia:refresh',refresh);window.addEventListener('focus',refocus);
  return()=>{window.removeEventListener('folia:refresh',refresh);window.removeEventListener('focus',refocus)}
 },[loc.pathname]);
 useEffect(()=>{
   if(!loaded)return;
   if(current&&!tabs.includes(current)){setTabs(t=>[...new Set([...t,current])]);return}
   try{localStorage.setItem(storage,JSON.stringify({tabs,active:current}))}catch{}
   last.current=current;
 },[current,tabs,loaded]);
 async function flush(id){
   const w=frames.current.get(id)?.contentWindow;
   if(!w)return true;
   try{await w.texowlBeforeUpdate?.();if(!w.openLeafPending?.())return true}catch{}
   warn('A save is pending. Resolve it in this project before switching.');return false;
 }
 async function go(path,state){
   if(!path.startsWith('/app/')||!(await flush(current)))return;
   warn('');navigate(path,{state});
 }
 const start=action=>go('/app/projects',{openAction:action,seq:Date.now()});
 async function close(id){
   if(!id||!(await flush(id)))return;
   const next=tabs.filter(t=>t!==id);
   if(id===current){const target=next[Math.min(tabs.indexOf(id),next.length-1)];navigate(target?'/app/editor/'+target:'/app/projects',{replace:true})}
   setTabs(next);
 }
 function key(k){
   if(k==='close')return close(current);
   if(k==='picker')return show(v=>!v);
   if(k==='new')return start('select');
   if(!tabs.length)return;
   const idx=tabs.indexOf(current);
   const t=k==='next'?tabs[(idx+1)%tabs.length]:k==='prev'?tabs[(idx+tabs.length-1)%tabs.length]:tabs[Number(k)-1];
   if(t)go('/app/editor/'+t);
 }
 useEffect(()=>{
   const msg=e=>{
    if(e.origin!==location.origin||!e.data?.folio)return;
    const [id]=[...frames.current].find(([,f])=>f.contentWindow===e.source)||[];
    if(!id)return;
    if(e.data.folio==='rename'){refresh();return}
    if(id!==current)return;
    if(e.data.folio==='go')go(e.data.path);
    if(e.data.folio==='key')key(e.data.key);
    if(e.data.folio==='save'&&e.data.path.startsWith('/api/projects/'+id+'/'))window.webkit.messageHandlers.exportFile.postMessage({path:e.data.path,name:e.data.name});
   };
   const hot=e=>{const k=projectKey(e);if(k){e.preventDefault();key(k)}};
   const save=()=>{
     const frame=frames.current.get(current);
     if(!frame||frame.getAttribute('aria-hidden')!=='false')return;
     const w=frame.contentWindow;
     w?.dispatchEvent(new w.Event('folia:save'));
   };
   window.addEventListener('folia:save',save);
   const cmd=e=>{const w=frames.current.get(current)?.contentWindow;if(w)w.dispatchEvent(new w.CustomEvent('ol:tab',{detail:e.detail}))};
   const native=e=>key(e.detail);
   const imported=e=>go('/app/editor/'+e.detail);
   window.addEventListener('folia:imported',imported);
   window.addEventListener('message',msg);window.addEventListener('keydown',hot,true);window.addEventListener('ol:tab',cmd);window.addEventListener('folia:project',native);
   window.texowlBeforeUpdate=async()=>{await Promise.all([...frames.current.keys()].map(flush))};
   window.openLeafPending=()=>[...frames.current.values()].some(f=>f.contentWindow?.openLeafPending?.());
   return()=>{window.removeEventListener('folia:save',save);window.removeEventListener('folia:imported',imported);window.removeEventListener('message',msg);window.removeEventListener('keydown',hot,true);window.removeEventListener('ol:tab',cmd);window.removeEventListener('folia:project',native)};
 });
 const tabBlock=useRef(false);
 function tabDown(e,id){
   if(e.button!==0||e.ctrlKey)return;
   tabBlock.current=false;
   const host=e.currentTarget;
   host.setPointerCapture?.(e.pointerId);
   host.dataset.pressed='yes';
   drag.current={id,host,x:e.clientX,y:e.clientY,ptr:e.pointerId}
 }
 useEffect(()=>{
   function reset(){
    const g=drag.current;
    if(!g)return;
    delete g.host.dataset.pressed;
    g.target?.removeAttribute('data-slot');
    drag.current=null;tabBlock.current=true
   }
   const over=e=>{
    const g=drag.current;
    if(!g||e.pointerId!==g.ptr)return;
    const el=document.elementFromPoint(e.clientX,e.clientY);
    if(!g.moving&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<6){
      if(!g.host.contains(el))delete g.host.dataset.pressed;
      return
    }
    g.moving=true
    delete g.host.dataset.pressed
    g.target?.removeAttribute('data-slot')
    const target=el?.closest('[data-pid]')
    if(target&&target.dataset.pid!==g.id){
      g.target=target
      g.target.dataset.slot=e.clientX<g.x?'left':'right'
    }
   }
   const done=e=>{
    const g=drag.current;if(!g||g.ptr!==e.pointerId)return;
    const el=document.elementFromPoint(e.clientX,e.clientY)
    const t=el?.closest('[data-pid]')?.dataset.pid
    reset()
    tabBlock.current=!!g.moving||!g.host.contains(el)
    if(!g.moving||!t||t===g.id)return
    setTabs(old=>{if(!old.includes(t)||!old.includes(g.id))return old;const next=old.filter(k=>k!==g.id);next.splice(old.indexOf(t),0,g.id);return next})
   }
   const escape=e=>{if(e.key==='Escape')reset()}
   const bindings=[['pointerdown',reset],['pointerup',done],['pointermove',over],['pointercancel',reset],['keydown',escape],['blur',e=>{if(e.target===window)reset()}]]
   bindings.forEach(([k,fn])=>window.addEventListener(k,fn,true));
   return()=>bindings.forEach(([k,fn])=>window.removeEventListener(k,fn,true))
 },[]);
 const documents=React.useMemo(()=>{
   const registered=new Set(items.map(p=>p.location?.normalize()));
   return [...items,...tree.found.filter(f=>!registered.has(f.location.normalize()))];
 },[items,tree]);
 const moves=usePaperMove({frames,refresh,selectFolder,warn});
 const ui={moves,items,go,current,start,refresh,documents,folder,selectFolder,visit,directories:tree.folders,partial:tree.partial};
 return <ProjectsContext.Provider value={ui}>
  <div className="desk">
   <nav className="desk-tabs" aria-label="Open projects">
    <button title="Projects" onClick={()=>go('/app/projects')} aria-pressed={!current}><House size={16}/></button>
    {current&&<button title="Project folders" aria-pressed={drawer} onClick={()=>show(!drawer)}><PanelLeft size={16}/></button>}
    <div className="project-strip">{tabs.map(id=>{
      const p=items.find(p=>p.id===id);if(!p)return null;
      return <div className={'project-chip '+(id===current?'now':'')} key={id} data-pid={id}>
       <button aria-pressed={id===current} title={p.location} onPointerDown={e=>tabDown(e,id)} onClick={e=>{if(!e.ctrlKey&&(!tabBlock.current||!e.detail))go('/app/editor/'+id)}}><Folder size={14}/><span>{p.name}</span></button>
       <button title={'Close project '+p.name} onClick={e=>{e.stopPropagation();close(id)}}><X size={13}/></button></div>
    })}</div>
    <button title="New project (⌘T)" onClick={()=>start('select')}><Plus size={18}/></button>
   </nav>
   {moves.drag&&<div className="paper-ghost" style={{left:moves.drag.x,top:moves.drag.y}}>{moves.drag.label}</div>}
   {moves.notice&&<button role="status" onClick={moves.clear} className="paper-landed">{moves.notice.text}　×</button>}
   {error&&<button className="desk-error" onClick={()=>warn('')}>{error}</button>}
   <div className="desk-body">
    {current&&drawer&&<aside className="desk-navigation"><LibraryTree/></aside>}
    {!current&&<div className="desk-index">{children}</div>}
    <div className="project-canvases" hidden={!current}>{tabs.map(id=><iframe key={id} title={'Workspace '+(items.find(p=>p.id===id)?.name||'project')} ref={el=>{if(el)frames.current.set(id,el);else frames.current.delete(id)}} src={'/app/editor/'+id} style={{visibility:id===current?'visible':'hidden',pointerEvents:id===current?'auto':'none'}} aria-hidden={id!==current} tabIndex={id===current?0:-1}/>)}</div>
   </div>
  </div>
 </ProjectsContext.Provider>
}

