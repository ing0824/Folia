// Modified by the Folia project, 2026-12-31. See CHANGES.
import React,{useEffect,useLayoutEffect,useState,useRef} from 'react'
import {X,FileText,Check} from 'lucide-react'
import {validGrid,makeTable} from './tableSize.js'
import {groups,equation,list,graphic,mathChoices} from './insertTemplates.js'
import api from '../../services/api.js'
import {projectFileUrl} from '../../services/files.js'
import './insert.css'

const titles={table:'Insert table',symbols:'Symbols',math:'Equation',figure:'Insert image',list:'Insert list'}
const listTypes=[['itemize','Bullets','•','•'],['enumerate','Numbered','1.','2.'],['description','Description','A','B']]
function Visual({type,preview}){
 if(type==='fraction')return <span className="frac"><i>x</i><i>y</i></span>
 if(type==='matrix')return <span className="matrix"><span>a　b</span><span>c　d</span></span>
 if(type==='sum')return <span><span className="frac"><small>n</small>∑<small>i=1</small></span> xᵢ</span>
 return <i>{preview}</i>
}
function Picker({apply}){
 const [rows,setRows]=useState('2'),[cols,setCols]=useState('3')
 const [over,point]=useState(null)
 const [r,c]=over||[Number(rows),Number(cols)]
 const valid=validGrid(r,c)
 return <>
 <div className="size-grip" onPointerLeave={()=>point(null)}>{Array.from({length:80},(_,i)=>{
   const y=Math.floor(i/10)+1,x=i%10+1
   return <button type="button" key={i} data-choice aria-label={y+' rows × '+x+' columns'} data-fill={y<=r&&x<=c} onFocus={()=>point([y,x])} onPointerEnter={()=>point([y,x])} onClick={()=>apply(()=>makeTable(y,x))}/>
 })}</div>
 <div className="dimension">{valid?r+' rows × '+c+' columns':'Enter 1–32 rows and columns'}</div>
 <form onSubmit={e=>{e.preventDefault();if(validGrid(+rows,+cols))apply(()=>makeTable(+rows,+cols))}}>
  <label>Rows<input required type="number" min="1" max="32" value={rows} onFocus={()=>point(null)} onChange={e=>{setRows(e.target.value);point(null)}}/></label>
  <label>Columns<input required type="number" min="1" max="32" value={cols} onFocus={()=>point(null)} onChange={e=>{setCols(e.target.value);point(null)}}/></label>
  <button className="affirm" type="submit" disabled={!validGrid(+rows,+cols)}>Insert</button>
 </form>
 </>
}
function Figures({project,apply,anchor}){
 const [files,show]=useState(null),[file,choose]=useState(''),[scale,size]=useState(75),[caption,edit]=useState(''),[figure,mode]=useState(false),[msg,error]=useState('')
 const [hasPkg,detected]=useState(false)
 const main=project.main_file||'main.tex'
 useEffect(()=>{
   let live=true,version=0
   const refresh=async()=>{
    const epoch=++version
    try{
     const result=(await api.get('/projects/'+project.id+'/files')).data.data
     const walk=ns=>ns.flatMap(n=>n.children?walk(n.children):[n.path])
     const paths=walk(result).filter(f=>/\.(?:png|jpe?g|pdf)$/i.test(f)).sort()
     if(!live||version!==epoch)return
     show(paths);choose(prev=>paths.includes(prev)?prev:paths[0]||'');error('')
    }catch{if(live)error('Cannot load project images.')}
   }
   refresh();window.addEventListener('folia:assets',refresh)
   const source=main===anchor.file?Promise.resolve(anchor.doc.toString()):api.get(projectFileUrl(project.id,main)).then(r=>r.data?.data||r.data)
   source.then(text=>{if(live)detected(/\\(?:usepackage|RequirePackage)(?:\[[^\]]*\])?\{[^}]*\bgraphicx\b/.test(String(text).replace(/(?<!\\)%[^\n]*/g,'')))}).catch(()=>{})
   return()=>{live=false;window.removeEventListener('folia:assets',refresh)}
 },[project.id,main])
 return <>
  <div className="local-image-list">{files?.map(f=><button key={f} data-choice aria-pressed={f===file} onClick={()=>choose(f)} title={f}>
   {/\.pdf$/i.test(f)?<FileText size={24}/>:<img src={'/api'+projectFileUrl(project.id,f)} alt="" draggable={false}/>}
   <span>{f.split('/').pop()}<small>{f.includes('/')?f.split('/').slice(0,-1).join('/'):'Project root'}</small></span>{f===file&&<Check size={15}/>}</button>)}
  </div>
  {(!files?.length||msg)&&<p>{msg||(!files?'Checking project…':'Drop PNG, JPEG or PDF files into File tree first.')}</p>}
  {!hasPkg&&<p className="needs-package">Check the preamble for <code>{'\\usepackage{graphicx}'}</code>. Folia leaves it unchanged.</p>}
  {file&&<><label className="width-scale">Width <input type="range" min="10" max="100" step="5" value={scale} onChange={e=>size(+e.target.value)}/>{scale}%</label>
   <label className="figure-toggle"><input type="checkbox" checked={figure} onChange={e=>mode(e.target.checked)}/>Figure with caption</label>
   {figure&&<input className="figure-caption" placeholder="Caption" aria-label="Caption" value={caption} onChange={e=>edit(e.target.value)}/>}
   <button className="affirm" onClick={()=>apply(()=>graphic(file,scale,caption,figure))}>Insert image</button></>}
 </>
}
export default function InsertPanel({project,session,close,commit}){
 const {kind,anchor,button}=session
 const root=useRef(null),[group,choose]=useState(Object.keys(groups)[0]),[error,warn]=useState('')
 const [point,place]=useState(null)
 const tools=groups[group].split(' ')
 const [bb,found]=useState(false)
 useEffect(()=>{
   if(kind!=='symbols')return
   let live=true
   const main=project.main_file||'main.tex'
   const check=text=>{if(live)found(/\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\])?\s*\{[^}]*\b(?:amssymb|amsfonts|unicode-math|newtxmath|mathpazo|txfonts)\b|\\(?:newcommand|providecommand)\s*\{?\\mathbb/.test(String(text).replace(/(?<!\\)%[^\n]*/g,'')))}
   if(main===anchor.file)check(anchor.doc.toString())
   else api.get(projectFileUrl(project.id,main)).then(r=>check(r.data.data)).catch(()=>{})
   return()=>{live=false}
 },[project.id,kind,anchor])
 const apply=fn=>{
  try{
   if(anchor.math&&['table','list','figure'].includes(kind))throw Error('Place the cursor outside math first.')
   const result=fn()
   if(!commit(result))warn('The document changed. Close and choose a new insertion point.')
  }catch(e){warn(e.message)}
 }
 useLayoutEffect(()=>{
  function pos(){
   if(!button?.isConnected)return close(false)
   const b=button.getBoundingClientRect(),bounds=button.closest('.ol-bar')?.getBoundingClientRect()
   const left=Math.max(8,Math.min(innerWidth-root.current.offsetWidth-8,b.left-8))
   const top=(bounds||b).bottom+4
   place({left,top,maxHeight:Math.max(140,innerHeight-top-10)})
  }
  pos();window.addEventListener('resize',pos)
  const stop=e=>{if(root.current?.contains(e.target)||e.target.closest('[data-insert-tool]'))return;close(false)}
  const dismiss=()=>close(false)
  const key=e=>{
    if(e.isComposing||e.keyCode===229)return
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);return}
    if(e.key==='Enter'&&e.target===root.current){root.current.querySelector('[data-choice]')?.focus();return}
    if(e.target.closest('input,select,textarea')||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return
    const items=Array.from(root.current?.querySelectorAll('[data-choice]')||[])
    if(!items.length)return
    e.stopPropagation();e.preventDefault()
    const index=items.indexOf(document.activeElement),steps={symbols:6,math:2,list:1,table:10,figure:1}[kind]
    const offset={ArrowUp:-steps,ArrowDown:steps,ArrowLeft:-1,ArrowRight:1}[e.key]
    items[index<0?0:(index+items.length+offset)%items.length]?.focus()
  }
  document.addEventListener('pointerdown',stop,true)
  window.addEventListener('keydown',key,true)
  const host=parent!==window?parent.document:null
  host?.addEventListener('pointerdown',dismiss,true)
  return()=>{window.removeEventListener('resize',pos);document.removeEventListener('pointerdown',stop,true);
   window.removeEventListener('keydown',key,true);host?.removeEventListener('pointerdown',dismiss,true)}
 },[button,kind])
 useEffect(()=>{root.current?.focus({preventScroll:true})},[])
 return <section ref={root} className="insert-flyout" aria-label={titles[kind]} role="dialog" tabIndex={-1} style={point||{visibility:'hidden'}}>
  <header>{titles[kind]}<button title="Close insertion panel" onClick={()=>close(true)}><X size={15}/></button></header>
  {kind==='symbols'&&<>
    <select aria-label="Symbol category" value={group} onChange={e=>choose(e.target.value)}>{Object.keys(groups).map(label=><option key={label}>{label}</option>)}</select>
    {group.startsWith('Blackboard')&&!bb&&<p className="needs-package">For <code>{'\\mathbb'}</code>, check for amsfonts, amssymb or equivalent support. No preamble changes.</p>}
    <div className="symbol-set">{tools.map((s,i)=>{
     if(i%2)return null
     const cmd=tools[i+1].startsWith(':')?tools[i+1].slice(1):'\\'+tools[i+1]
     return <button data-choice key={s} title={cmd} aria-label={s+' '+cmd} onClick={()=>apply(()=>equation('symbol','',anchor.math,cmd))}>{s}</button>
    })}</div></>}
  {kind==='math'&&<div className="formula-set">{mathChoices.map(([id,label,preview])=>
    <button data-choice key={id} title={label} onClick={()=>apply(()=>equation(id,anchor.selected,anchor.math))}><div><Visual type={id} preview={preview}/></div><small>{label}</small></button>
  )}</div>}
  {kind==='list'&&<div className="list-set">{listTypes.map(([id,label,one,two])=>
    <button data-choice key={id} onClick={()=>apply(()=>list(id,anchor.selected))}><span><i>{one}</i><b/><i>{two}</i><b/></span>{label}</button>
  )}</div>}
  {kind==='figure'&&<Figures project={project} anchor={anchor} apply={apply}/>}
  {kind==='table'&&<Picker apply={apply}/>}
  {error&&<p role="alert">{error}</p>}
 </section>
}
