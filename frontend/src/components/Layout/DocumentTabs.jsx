// Modified by the Folia project, 2026-12-31. See CHANGES.
/* Folia local edition · modified 2026-12-30 */
// Folia 1.3 • 2026-12-30
import React,{useState,useEffect,useRef} from 'react';
import {X,ChevronDown,FileText} from 'lucide-react';
import {createPortal} from 'react-dom';
import {ContextMenu} from './TabPopup.jsx';
function label(path,tabs){
  const parts=path.split('/'),name=parts.pop();
  return tabs.some(t=>t!==path&&t.split('/').pop()===name)?name+' · '+(parts.join('/')||'root'):name;
}
export function tabsKey(id){return 'openleaf.tabs.v1:'+id}
export function stateKey(id,path){return 'openleaf.undo.v1:'+id+':'+path}
export function restoreTabs(id,tree,main,wanted){
  const paths=new Set();
  function collect(items){for(const item of items){if(item.type==='folder')collect(item.children||[]);else paths.add(item.path)}}
  collect(tree);
  let last;
  try{last=JSON.parse(localStorage.getItem(tabsKey(id)))}catch{}
  const tabs=Array.isArray(last?.tabs)?last.tabs.filter(t=>paths.has(t)):[];
  if(!tabs.length && main && (!last||last.tabs?.length))tabs.push(main);
  if(wanted&&paths.has(wanted)&&!tabs.includes(wanted))tabs.push(wanted);
  return {tabs,active:tabs.includes(wanted)?wanted:tabs.includes(last?.active)?last.active:tabs[0]||null};
}
export default function DocumentTabs({strip,tabs,setTabs,active,select,close,dirty}){
  const [menu,setMenu]=useState(null);
  const gesture=useRef(null);
  function move(path,to){
    setTabs(old=>{
      const from=old.indexOf(path);
      if(from===-1||from===to||to<0||to>=old.length)return old;
      const next=[...old];next.splice(from,1);next.splice(to,0,path);return next;
    });
  }
  useEffect(()=>{
    const end=e=>{
      const g=gesture.current;
      if(!g)return;
      gesture.current=null;
      if(Math.abs(e.clientX-g.x)>7){
        const el=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-tab-index]');
        if(el)move(g.path,Number(el.dataset.tabIndex));
      }
    };
    window.addEventListener('pointerup',end,true);
    return()=>window.removeEventListener('pointerup',end,true);
  },[]);
  const open=(e,path)=>{e.preventDefault();e.stopPropagation();setMenu({path,x:e.clientX,y:e.clientY})};
  const at=menu?tabs.indexOf(menu.path):-1;
  return <div className="doc-bar"><div ref={strip} role="tablist" aria-label="Open files" className="doc-tabs">
    {tabs.map((path,i)=><div key={path} data-tab-index={i} className="doc-tab" data-active-tab={path===active?'true':undefined}
       onPointerDown={e=>{if(e.button===0&&!e.target.closest('.tab-close')){gesture.current={x:e.clientX,path};select(path)}}}
       onAuxClick={e=>{if(e.button===1)close(path)}} onContextMenu={e=>open(e,path)}>
       <button role="tab" title={path} aria-selected={path===active} onClick={()=>select(path)}>
         <FileText size={13}/><span>{label(path,tabs)}</span>{dirty(path)&&<b className="tab-dirty" aria-label="Unsaved changes">●</b>}
       </button>
       <button className="tab-close" title={'Close '+path} onClick={e=>{e.stopPropagation();close(path)}}><X size={13}/></button>
    </div>)}
  </div><button className="tab-list" title="Tab actions" disabled={!active} onClick={e=>open(e,active)}><ChevronDown size={15}/></button>
  {menu&&createPortal(<ContextMenu menu={menu} dismiss={()=>setMenu(null)} choices={[
    ['Close tab',()=>close(menu.path),false,'⌘W'],
    ['Close other tabs',()=>close(menu.path,'others'),tabs.length<2],
    ['Close all tabs',()=>close(menu.path,'all')],
    ['Move left',()=>move(menu.path,at-1),at<=0],
    ['Move right',()=>move(menu.path,at+1),at===tabs.length-1],
    ...tabs.map(p=>[label(p,tabs),()=>select(p),false,p===active?'✓':''])
  ]}/>,document.body)}</div>
}
