// Modified by the Folia project, 2026-12-31. See CHANGES.
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {FileText,MoreHorizontal,FilePenLine,FolderSearch,FolderInput,Copy,Trash2,RotateCcw} from 'lucide-react'
import {reveal} from './FolderPicker.jsx'

function Popup({menu,actions,dismiss}){
 const ref=useRef(null)
 useLayoutEffect(()=>{
  const el=ref.current
  const {width,height}=el.getBoundingClientRect()
  el.style.left=Math.max(6,Math.min(menu.x,innerWidth-width-6))+'px'
  el.style.top=Math.max(6,menu.y+height+6>innerHeight?menu.above-height:menu.y)+'px'
  el.focus({preventScroll:true})
 },[menu])
 useEffect(()=>{
  const close=e=>{if(!ref.current?.contains(e.target)&&!e.target.closest?.('[data-more]'))dismiss()}
  const cancel=()=>dismiss()
  window.addEventListener('pointerdown',close,true)
  window.addEventListener('blur',cancel)
  window.addEventListener('resize',cancel)
  window.addEventListener('scroll',close,true)
  return()=>{window.removeEventListener('pointerdown',close,true);window.removeEventListener('blur',cancel);window.removeEventListener('resize',cancel);window.removeEventListener('scroll',close,true)}
 },[dismiss])
 const key=e=>{
  if(e.key==='Escape'||e.key==='Tab'){e.preventDefault();e.stopPropagation();dismiss(true);return}
  const list=[...ref.current.children],i=list.indexOf(document.activeElement)
  if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return
  e.preventDefault();e.stopPropagation()
  const j=e.key==='Home'?0:e.key==='End'?list.length-1:e.key==='ArrowDown'?(i+1)%list.length:i<=0?list.length-1:i-1
  list[j].focus({preventScroll:true})
 }
 return <div ref={ref} role="menu" tabIndex={-1} className="page-menu desktop-popup" onKeyDown={key}
   onContextMenu={e=>e.preventDefault()} onMouseDown={e=>{if(e.button===0)e.preventDefault()}}>
   {actions.map(([label,Icon,fn,danger])=><button role="menuitem" key={label} className={danger?'danger':''}
      onClick={e=>{e.stopPropagation();dismiss();fn(e)}}><Icon size={15}/>{label}</button>)}
 </div>
}

export default function ManuscriptRows({rows,trash,desk,open,restore,duplicate,remove,move,format}){
 const [picked,pick]=useState(''),[menu,pop]=useState(null)
 const records=useRef(new Map()),pressed=useRef(null),openLock=useRef(false)
 const current=rows.find(p=>p.id===picked)
 const clearPress=()=>{pressed.current?.removeAttribute('data-down');pressed.current=null}
 const dismiss=(focus=false)=>{
   pop(null)
   if(focus)records.current.get(picked)?.focus({preventScroll:true})
 }
 function focus(p,scroll=false){
   pick(p.id)
   const el=records.current.get(p.id)
   el?.focus({preventScroll:true})
   if(scroll)el?.scrollIntoView({block:'nearest',behavior:'instant'})
 }
 function launch(p){
   if(!p||trash||openLock.current)return
   openLock.current=true
   Promise.resolve(open(p)).finally(()=>{openLock.current=false})
 }
 useEffect(()=>{
  if(picked&&!current){pick('');pop(null)}
 },[current,picked])
 useEffect(()=>{
  function available(){
   const target=document.activeElement
   return !menu&&!document.querySelector('[role=dialog],.quick-open')&&!target?.closest('input,textarea,select,[contenteditable=true],.tree-filter,[role=menu]')
  }
  function go(){if(available())launch(current)}
  function key(e){
   if(e.defaultPrevented||e.isComposing||e.keyCode===229||e.altKey||e.ctrlKey||!available())return
   const row=e.target.closest('[data-record]')
   if(e.target.closest('button,a')&&!row)return
   if(e.key==='Escape'){pick('');clearPress();return}
   if(e.metaKey&&(e.key==='o'||e.key==='O')){e.preventDefault();go();return}
   if(e.metaKey||e.shiftKey)return
   if(e.key==='Enter'&&current&&!e.target.closest('[data-more]')){e.preventDefault();launch(current);return}
   if(!['ArrowDown','ArrowUp'].includes(e.key)||!rows.length)return
   e.preventDefault()
   const at=rows.findIndex(p=>p.id===picked)
   const next=at===-1?(e.key==='ArrowUp'?rows.length-1:0):Math.max(0,Math.min(rows.length-1,at+(e.key==='ArrowDown'?1:-1)))
   focus(rows[next],true)
  }
  window.addEventListener('keydown',key)
  window.addEventListener('desk:open',go)
  const release=['pointerdown','pointerup','pointercancel','blur']
  release.forEach(k=>window.addEventListener(k,clearPress,true))
  return()=>{window.removeEventListener('keydown',key);window.removeEventListener('desk:open',go);release.forEach(k=>window.removeEventListener(k,clearPress,true))}
 })
 function context(e,p,button=false){
  e.preventDefault();e.stopPropagation();clearPress()
  const r=e.currentTarget.getBoundingClientRect()
  focus(p)
  const x=button?r.right-184:e.clientX,y=button?r.bottom+4:e.clientY
  pop({paper:p,x,y,above:button?r.top-4:y})
 }
 const actions=p=>[
  ...(!trash?[['Open',FilePenLine,()=>launch(p)]]:[]),
  ['Show in Finder',FolderSearch,()=>reveal(p.location)],
  ...(trash?[['Restore',RotateCcw,()=>restore(p)]]:p.unregistered?[]:[
    ['Move to…',FolderInput,()=>move(p)],['Duplicate',Copy,e=>duplicate(p.id,e)],['Move to Trash',Trash2,e=>remove(p,e),true]
  ])
 ]
 return <>
  <div role="listbox" aria-label="Manuscripts" className="desk-records">
   {rows.map((p,i)=>{
    const source=trash?{}:desk.moves.source(p)
    return <div role="option" key={p.id} ref={el=>{if(el)records.current.set(p.id,el);else records.current.delete(p.id)}} data-record={p.id}
      tabIndex={current?picked===p.id?0:-1:i===0?0:-1} aria-selected={picked===p.id} className="record desk-record" {...source}
      onPointerDown={e=>{
       if(e.target.closest('.row-options')||e.button!==0||e.ctrlKey)return
       clearPress();pressed.current=e.currentTarget;pressed.current.dataset.down='yes'
       source.onPointerDown?.(e)
      }}
      onPointerMove={e=>{if(pressed.current&&!pressed.current.contains(document.elementFromPoint(e.clientX,e.clientY)))clearPress()}}
      onMouseDown={e=>{if(e.ctrlKey&&e.button===0)context(e,p)}}
      onContextMenu={e=>context(e,p)}
      onClick={e=>{if(e.button===0&&!e.ctrlKey&&!e.target.closest('.row-options')){pop(null);focus(p)}}}
      onDoubleClick={e=>{if(e.button===0&&!e.ctrlKey&&!e.target.closest('.row-options')&&!desk.moves.suppressed())launch(p)}}>
      <div className="record-open"><FileText size={17}/><strong>{p.folderName||p.name}</strong>
      {p.parentFolder&&p.parentFolder!==desk.folder&&<span className="record-folder">{p.parentFolder}</span>}</div>
      <span>{p.main_file}</span><span>{({auto:'Auto',xelatex:'XeLaTeX',pdflatex:'pdfLaTeX',lualatex:'LuaLaTeX'})[p.compiler]||p.compiler}</span>
      <span>{format(p)}</span><div className="row-options">
      <button data-more title={'Actions for '+p.name} aria-expanded={menu?.paper.id===p.id} aria-haspopup="menu"
       onClick={e=>{if(menu?.paper.id===p.id){e.stopPropagation();dismiss(true)}else context(e,p,true)}}><MoreHorizontal size={17}/></button></div>
     </div>
   })}
  </div>
  {menu&&<Popup menu={menu} actions={actions(menu.paper)} dismiss={dismiss}/>}
 </>
}
