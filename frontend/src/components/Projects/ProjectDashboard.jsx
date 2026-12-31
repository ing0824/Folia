// Modified by the Folia project, 2026-12-31. See CHANGES.
import ManuscriptRows from './ManuscriptRows.jsx';
import {FolderPicker} from './FolderPicker.jsx';
import {FolderInput} from 'lucide-react';
import {inFolder} from '../../FolderTree.jsx';
import {MoreHorizontal,ChevronDown,ChevronRight,ArrowDownWideNarrow,FilePenLine,BookOpen} from 'lucide-react';
import * as pdf from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
pdf.GlobalWorkerOptions.workerSrc=worker;
// Folia 1.4 • 2026-12-30
/* Folia 1.3 • modified 2026-12-30 • see CHANGES */
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import {
  ArrowRight, Copy, Edit, FileText, FolderOpen, Github, PlusCircle, Trash2,
} from 'lucide-react';
import {reveal} from './FolderPicker.jsx';
import {RotateCcw,FolderSearch} from 'lucide-react';
import api from '../../services/api.js';
import { useDialog } from '../Common/DialogProvider.jsx';

// Name | Last modified | Compiler | actions — fixed side columns keep every row aligned.
// Breakpoints are one step later than usual because the sidebar takes 16rem of the window.
const ROW_GRID = 'grid items-center gap-4 grid-cols-[minmax(0,1fr)_5.5rem] md:grid-cols-[minmax(0,1fr)_8.5rem_5.5rem] lg:grid-cols-[minmax(0,1fr)_8.5rem_6rem_5.5rem]';
const RECENT_COUNT = 5;

// SQLite timestamps are UTC without a zone marker.
const modifiedAt = (proj) => {
  const raw = proj.updated_at || proj.created_at;
  return raw && !/[zZ]|[+-]\d\d:?\d\d$/.test(raw) ? `${raw.replace(' ', 'T')}Z` : raw;
};

function formatModified(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 86400000);
  if (days <= 0) return `Today, ${date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

const SORTS = {
  modified: { label: 'Last modified', compare: (a, b) => new Date(modifiedAt(b)) - new Date(modifiedAt(a)) },
  name: { label: 'Name', compare: (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }) },
  created: { label: 'Date created', compare: (a, b) => String(b.created_at).localeCompare(String(a.created_at)) },
};

/**
 * Project list. mode "recent" (Dashboard) shows the latest few projects;
 * mode "all" (All Projects) shows every project with sorting. A search
 * from the top bar always shows every match.
 */
export default function ProjectDashboard({ mode = 'recent', onLoaded }) {
  const dialog = useDialog();
  const navigate = useNavigate();
  const { query, openCreate,trash,folder,desk } = useOutletContext();
  const [projects, setProjects] = useState([]);
  const [removed,remember]=useState(null);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState(() => {
    try { return localStorage.getItem('texowl-project-sort') || 'modified'; } catch { return 'modified'; }
  });

  useEffect(() => {
    if(!trash)return;
    api.get('/projects',{params:{trash:trash?1:0}})
      .then((res) => {
        const list = res.data.data || [];
        setProjects(list);
        onLoaded?.(list);
      })
      .catch((err) => console.error('Failed to load projects', err))
      .finally(() => setLoading(false));
  }, [trash]);

  useEffect(()=>{if(!trash){setProjects(desk.documents);setLoading(false)}},[desk.documents,trash]);
  const changeSort = (value) => {
    setSort(value);
    try { localStorage.setItem('texowl-project-sort', value); } catch { /* ignore */ }
  };

  const searching = Boolean(query.trim());
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? projects.filter((p) => [p.name,p.main_file,p.description,p.parentFolder,p.folderName].join(' ').normalize().toLowerCase().includes(q.normalize()))
      : projects.filter(p=>trash||inFolder(p,folder));
    const order = mode === 'recent' && !searching ? SORTS.modified : SORTS[sort] || SORTS.modified;
    return [...filtered].sort(order.compare);
  }, [projects, query, searching, sort, mode,folder,trash]);

  const showAll = mode === 'all' || searching;
  const visible = showAll ? matches : matches.slice(0, RECENT_COUNT);

  const handleDelete = async (project, e) => {
    e.stopPropagation();
    const confirmed = await dialog.confirm({title:'Move project to Trash?',message:'“'+project.name+'” will disappear from the active list. Its folder, files and history stay in place. You can restore it from Trash.',confirmLabel:'Move to Trash'});
    if (!confirmed) return;
    try {
      await api.delete(`/projects/${project.id}`);
      window.dispatchEvent(new Event('folia:refresh'));remember(project);
      setProjects((current) => {
        const next = current.filter((p) => p.id !== project.id);
        onLoaded?.(next);
        return next;
      });
    } catch (err) {
      await dialog.alert({ title: 'Project not deleted', message: err.response?.data?.message || 'Folia could not delete this project.', tone: 'danger' });
    }
  };

  const handleDuplicate = async (id, e) => {
    e.stopPropagation();
    try {
      const res = await api.post(`/projects/${id}/duplicate`,{location:folder});
      if (res.data?.data?.id) navigate(`/app/editor/${res.data.data.id}`);
    } catch (err) {
      await dialog.alert({ title: 'Project not duplicated', message: err.response?.data?.message || 'Folia could not duplicate this project.', tone: 'danger' });
    }
  };

  const restore=async p=>{
    try{await api.post('/projects/'+p.id+'/restore');window.dispatchEvent(new Event("folia:refresh"));if(trash)setProjects(list=>list.filter(v=>v.id!==p.id));else setProjects(list=>[p,...list]); remember(null);}
    catch(e){dialog.alert({title:'Could not restore',message:e.response?.data?.message||'Check the project folder.'});}
  };
  const [fold,setFold]=useState(false);
  const recent=projects.filter(p=>!p.unregistered&&inFolder(p,folder)).sort(SORTS.modified.compare).slice(0,4);
  const [moving,chooseParent]=useState(null);
  const open=p=>desk.visit(p);
  return <>
    {moving&&<FolderPicker value={moving.parentFolder} onPick={dest=>desk.moves.move(moving,dest)} close={()=>chooseParent(null)} moving/>}
    {removed&&<div className="ol-undo">Moved {removed.name} to Trash <button onClick={()=>restore(removed)}>Undo</button></div>}
    {!trash&&!searching&&recent.length>0&&<section className="writing">
     <button className="writing-title" aria-expanded={!fold} onClick={()=>setFold(!fold)}>Continue writing{fold?<ChevronRight/>:<ChevronDown/>}</button>
     {!fold&&<div className="folio-shelf">{recent.map((p,i)=><button {...desk.moves.source(p)} className="manuscript" key={p.id} onClick={()=>open(p)} title={p.location||'Open '+p.name}>
      <div className="sheet-mat"><Page project={p}/><span className="resume">Continue <ArrowRight size={14}/></span></div>
      <strong>{p.folderName||p.name}</strong><time>{p.parentFolder&&p.parentFolder!==folder?p.parentFolder+' · ':''}{formatModified(modifiedAt(p))}</time>
     </button>)}</div>}
    </section>}
    <section className="index-projects">
     <div className="index-title"><h2>{trash?'Trash':searching?'Search results':folder||'All projects'}</h2>
     <label><ArrowDownWideNarrow size={16}/>{SORTS[sort]?.label}<ChevronDown size={14}/><select aria-label="Sort projects" onChange={e=>changeSort(e.target.value)} value={sort}>{Object.entries(SORTS).map(([key,s])=><option value={key} key={key}>{s.label}</option>)}</select></label></div>
     {trash&&<p>Files and local history stay on disk. Restore a project to edit it.</p>}
     {visible.length>0&&<div className="record columns"><span>Project</span><span>Main file</span><span>Compiler</span><span>Last modified</span></div>}
     <ManuscriptRows rows={visible} trash={trash} desk={desk} open={open} restore={restore} duplicate={handleDuplicate} remove={handleDelete} move={chooseParent} format={p=>formatModified(modifiedAt(p))}/>
     {!loading&&!visible.length&&<div className="empty-study"><BookOpen size={36}/><h2>{searching?'No matching projects':trash?'Trash is empty':folder?'This folder is empty':'Your library is ready'}</h2>{!trash&&!searching&&<button className="primary-ink" onClick={openCreate}>{folder?'New project':'Create your first project'}</button>}</div>}
    </section>
  </>
}
function Page({project}){
 const ref=React.useRef(null);
 const [error,fail]=useState(false);
 useEffect(()=>{
   fail(false);
   let dead=false,job,render;
   const controller=new AbortController();
   (async()=>{
    const res=await fetch('/api/projects/'+project.id+'/pdf',{headers:{'X-TexOwl':'1'},signal:controller.signal});
    if(!res.ok||!res.headers.get('content-type')?.includes('pdf'))throw Error();
    const data=await res.arrayBuffer();if(dead)return;
    job=pdf.getDocument({data,isEvalSupported:false,disableFontFace:true,cMapUrl:location.origin+'/cmaps/',cMapPacked:true,standardFontDataUrl:location.origin+'/standard_fonts/'});
    const doc=await job.promise,page=await doc.getPage(1);
    if(dead)return;
    const dest=ref.current;
    const width=Math.round(Math.max(152,dest.clientWidth)*Math.min(2,window.devicePixelRatio||1));
    const viewport=page.getViewport({scale:(width*2)/page.getViewport({scale:1}).width});
    const c=document.createElement('canvas');c.width=viewport.width;c.height=viewport.height;
    render=page.render({canvasContext:c.getContext('2d'),viewport,intent:'print'});
    await render.promise;
    if(dead)return;
    dest.width=width;
    dest.height=Math.round(dest.width*c.height/c.width);
    const ctx=dest.getContext('2d');
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(c,0,0,dest.width,dest.height);
    dest.classList.add('painted');
    await job.destroy();job=null;
   })().catch(()=>{if(!dead){job?.destroy().catch(()=>{});job=null;fail(true)}});
   return()=>{dead=true;controller.abort();render?.cancel();job?.destroy().catch(()=>{})}
 },[project.id,project.updated_at]);
 return error?<div className="no-pdf"><FileText/><span>{project.main_file}</span></div>:<canvas ref={ref} aria-hidden="true"/>;
}
