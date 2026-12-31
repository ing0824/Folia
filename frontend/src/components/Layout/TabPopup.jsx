// Modified by the Folia project, 2026-12-31. See CHANGES.
/* Folia local edition · modified 2026-12-30 */
// Folia • 2026-12-30
import React,{useEffect,useRef} from 'react';
export function ContextMenu({menu,dismiss,choices}){
  const box=useRef(null);
  useEffect(()=>{
    const outside=e=>{if(!box.current?.contains(e.target))dismiss()};
    const key=e=>{if(e.key==='Escape')dismiss()};
    document.addEventListener('pointerdown',outside,true);window.addEventListener('keydown',key);
    return()=>{document.removeEventListener('pointerdown',outside,true);window.removeEventListener('keydown',key)};
  },[]);
  return <div ref={box} role="menu" className="tab-menu" style={{top:Math.min(menu.y,innerHeight*.43),left:Math.max(4,Math.min(innerWidth-286,menu.x))}}>
    {choices.map(([name,call,disabled,hint],i)=><button key={i} disabled={disabled} role="menuitem" onClick={()=>{dismiss();call()}}><span>{name}</span><small>{hint}</small></button>)}
  </div>
}
