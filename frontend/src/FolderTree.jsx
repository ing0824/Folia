// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.5 · folders are filesystem paths. A manuscript is always a leaf.
import React,{useState,useEffect} from 'react';
import {ChevronRight,Folder,FolderOpen,Filter,Plus,FileText,ArrowDownAZ,RefreshCw} from 'lucide-react';
import {useDialog} from './components/Common/DialogProvider.jsx';
import api from './services/api.js';
import './folders.css';

export const folderKey='folia.library.folder.v1';
export function readFolder(){try{return localStorage.getItem(folderKey)||''}catch{return ''}}
export function saveFolder(value){try{localStorage.setItem(folderKey,value)}catch{}}
export function inFolder(project,folder){
  return !folder||project.parentFolder===folder||project.parentFolder?.startsWith(folder+'/');
}

export default function FolderTree({desk}){
 const prompt=useDialog();
 const [expanded,expand]=useState(true);
 const [filter,filtering]=useState(false),[text,type]=useState(''),[reverse,invert]=useState(false);
 const q=text.trim().toLowerCase();
 const selected=desk.folder;
 const [opened,setOpened]=useState(new Set());
 useEffect(()=>{
   const parts=selected.split('/');
   setOpened(new Set(selected?parts.map((_,i)=>parts.slice(0,i+1).join('/')):[]));
   if(selected)expand(true);
 },[selected]);
 async function make(){
   const name=await prompt.prompt({title:'New folder',label:'Folder name in Library',confirmLabel:'Create folder'});
   if(!name?.trim())return;
   try{
    const r=await api.post('/library/new',{parent:'',name:name.trim()});
    type('');expand(true);await desk.refresh();desk.selectFolder(r.data.data.relative.normalize('NFC'));
   }catch(e){prompt.alert({title:'Folder not created',message:e.response?.data?.message||'Check the folder name.'})}
 }
 const folders=new Map(),papers=new Map();
 const push=(m,k,v)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(v)};
 const matches=new Set();
 for(const p of desk.documents){
  if(!p.parentFolder)continue;
  push(papers,p.parentFolder,p);
  if(q&&(p.parentFolder+'/'+p.name).toLowerCase().includes(q))matches.add(p.parentFolder);
 }
 for(const path of desk.directories){
  if(q&&path.toLowerCase().includes(q))matches.add(path);
  push(folders,path.split('/').slice(0,-1).join('/'),path);
 }
 const visible=new Set();
 if(q)for(const match of matches){
  const a=match.split('/');while(a.length){visible.add(a.join('/'));a.pop()}
 }
 const sort=(a,b)=>(reverse?-1:1)*a.localeCompare(b,undefined,{numeric:true});
 function draw(parent){
  return (folders.get(parent)||[]).sort(sort).filter(k=>!q||visible.has(k)).map(k=>{
   const open=opened.has(k)||!!q, title=k.split('/').pop(), files=papers.get(k)||[];
   const Icon=open?FolderOpen:Folder;
   return <div key={k} className="path-group">
    <button {...desk.moves.target(k)} title={'Library/'+k} aria-expanded={open} aria-current={selected===k?'page':undefined}
      onClick={()=>{type('');desk.selectFolder(!q&&opened.has(k)?parent:k)}}>
      <ChevronRight size={13}/><Icon size={15}/><span>{title}</span>
    </button>
    {open&&<div className="path-children">
     {draw(k)}
     {files.sort((a,b)=>sort(a.name,b.name)).filter(p=>!q||(k+'/'+p.name).toLowerCase().includes(q)).map(p=>
      <button {...desk.moves.source(p)} key={p.id} title={p.location} aria-current={desk.current===p.id?'page':undefined} onClick={()=>desk.visit(p)}>
       <FileText size={14}/><span>{p.folderName||p.name}</span>
      </button>)}
     {!files.length&&!folders.get(k)?.length&&<small>Empty folder</small>}
    </div>}
   </div>
  })
 }
 return <div className="project-tree real-folders">
  <div className="project-label">
   <button aria-expanded={expanded} onClick={()=>expand(!expanded)}><b>Folder</b><ChevronRight size={13}/></button>
   <button title="Filter folders" aria-pressed={filter} onClick={()=>{filtering(!filter);type('');expand(true)}}><Filter size={14}/></button>
   <button title="New folder" aria-label="New folder" onClick={make}><Plus size={17}/></button>
  </div>
  {filter&&<div className="tree-filter"><input autoFocus placeholder="Filter folders" value={text} onChange={e=>type(e.target.value)}/>
   <button title="Reverse order" onClick={()=>invert(!reverse)}><ArrowDownAZ size={14}/></button>
   <button title="Refresh folders" onClick={()=>desk.refresh()}><RefreshCw size={14}/></button></div>}
  {expanded&&<div className="tree-scroll">{draw('')}
   {!desk.directories.length&&<small>Create a folder with +</small>}
   {!!q&&!visible.size&&<small>No matching folders</small>}
   {desk.partial&&<small>Some folders could not be listed.</small>}
  </div>}
 </div>
}
