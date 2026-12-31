// Modified by the Folia project, 2026-12-31. See CHANGES.
// Internal pointer gestures only. Never accept files or external drag payloads.
import {useEffect,useRef,useState} from 'react';
import api from './services/api.js';

export default function usePaperMove({frames,refresh,selectFolder,warn}){
 const gesture=useRef(null),blockClick=useRef(0),pending=useRef(false),moveRef=useRef();
 const [drag,setDrag]=useState(null),[notice,notify]=useState(null);
 useEffect(()=>{
  if(!notice)return;
  const timeout=setTimeout(()=>notify(null),5200);
  return()=>clearTimeout(timeout);
 },[notice]);
 async function move(p,dest){
  if(!p||p.unregistered||pending.current||p.parentFolder===dest)return;
  pending.current=true;
  try{
   const win=frames.current.get(p.id)?.contentWindow;
   if(win&&(!win.foliaCanMove?.()||win.openLeafPending?.()))throw Error('Finish saving and compiling this project before moving it.');
   await api.post('/projects/'+p.id+'/move',{source:p.location,location:dest});
   await refresh();
   selectFolder(dest);warn('');
   notify({dest,text:'Moved '+(p.folderName||p.name)+' to Folia'+(dest?'/'+dest:'')});
  }catch(e){warn(e.response?.data?.message||e.message||'Move failed. Check the folder in Finder.')}
  finally{pending.current=false}
 }
 moveRef.current=move;
 useEffect(()=>{
  function cancel(){
    if(gesture.current)blockClick.current=true;
    gesture.current=null;setDrag(null);
  }
  function hover(e){
    const g=gesture.current;
    if(!g||e.pointerId!==g.pointer)return;
    if(!g.active&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<6)return;
    g.active=true;
    const el=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-folder-drop]');
    const to=el?.dataset.folderDrop;
    const valid=to!==undefined&&g.p.parentFolder!==to;
    setDrag({dest:valid?to:null,label:valid?'Move to Folia'+(to?'/'+to:''):g.p.name,
     x:Math.min(innerWidth-230,e.clientX+14),y:Math.min(innerHeight-50,e.clientY+14)});
    if(el)el.scrollIntoView({block:'nearest'});
  }
  function end(e){
    const g=gesture.current;
    if(!g||e.pointerId!==g.pointer)return;
    const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-folder-drop]')?.dataset.folderDrop;
    const wasDrag=g.active||Math.hypot(e.clientX-g.x,e.clientY-g.y)>=6;
    const inside=g.host.contains(document.elementFromPoint(e.clientX,e.clientY));
    cancel();
    blockClick.current=wasDrag||!inside;
    if(wasDrag&&target!==undefined&&target!==g.p.parentFolder)moveRef.current(g.p,target)
  }
  const begin=()=>{if(gesture.current)cancel();blockClick.current=false};
  const click=e=>{if(e.detail&&blockClick.current){e.preventDefault();e.stopImmediatePropagation()}};
  const escape=e=>{if(e.key==='Escape')cancel()};
  const bindings=[['pointerdown',begin],['pointermove',hover],['pointerup',end],['pointercancel',cancel],['keydown',escape],['click',click],['blur',e=>{if(e.target===window)cancel()}]];
  bindings.forEach(([name,fn])=>window.addEventListener(name,fn,true));
  return()=>bindings.forEach(([name,fn])=>window.removeEventListener(name,fn,true))
 },[]);
 const source=p=>!p||p.unregistered?{}:{
   draggable:false,'data-paper-move':p.id,
   onPointerDown(e){
     blockClick.current=0;
     if(e.button!==0||e.ctrlKey||pending.current||e.target.closest('.row-options'))return;
     gesture.current={p,host:e.currentTarget,pointer:e.pointerId,x:e.clientX,y:e.clientY};
     (e.target.closest('button')||e.currentTarget).setPointerCapture?.(e.pointerId)
   }
 };
 const target=dest=>({'data-folder-drop':dest,'data-move-state':drag?.dest===dest?'target':notice?.dest===dest?'landed':undefined});
 return {move,source,target,drag,notice,suppressed:()=>!!blockClick.current,clear:()=>notify(null)};
}
