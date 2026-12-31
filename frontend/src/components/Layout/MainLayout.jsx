// Modified by the Folia project, 2026-12-31. See CHANGES.
import {quickAction,matchingProjects} from '../../studioSearch.js';
import {BookOpen,CornerDownLeft,ArrowUp,ArrowDown,FileText,X} from 'lucide-react';
import {ProjectsContext} from '../../Desk.jsx';
import libraryStyle from '../../studio.css?inline';
// Folia 1.4 • 2026-12-30
/* Folia 1.3 • modified 2026-12-30 • see CHANGES */
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import '../../workspace.css';
import {LibraryTree} from '../../Desk.jsx';
import {FolderPicker} from '../Projects/FolderPicker.jsx';
import {useLocation} from 'react-router-dom';
import {Trash2,FolderInput,FolderOpen} from 'lucide-react';
import React, {useState,useEffect} from 'react';
import {Link, Outlet, useNavigate} from 'react-router-dom';
import {Plus,Search,Archive,Info,Moon,Sun} from 'lucide-react';
import CreateProjectModal from '../Projects/CreateProjectModal.jsx';
import {useDialog} from '../Common/DialogProvider.jsx';
import useTheme from '../../hooks/useTheme.js';
import api from '../../services/api.js';

export default function MainLayout(){
  const {isDark,toggleTheme}=useTheme();
  const desk=React.useContext(ProjectsContext);
  const folder=desk.folder;
  const copyFolder=()=>window.webkit.messageHandlers.importFolder.postMessage({location:folder});
  const [browse,setBrowse]=useState(false);
  const location=useLocation();
  useEffect(()=>{
    const action=location.state?.openAction;
    if(!action)return;
    if(action==='open')setBrowse(true);
    else if(action==='copy')copyFolder();
    else setStep(action);
    window.history.replaceState({...window.history.state,usr:null},'');
  },[location.state?.seq]);
  const trash=useLocation().pathname==='/app/trash';
  const [query,setQuery]=useState('');
  const [step,setStep]=useState('');
  const openCreate=()=>setStep('select');
  const go=useNavigate(), dialog=useDialog();
  const open=p=>desk.visit(p);
  async function create({name,template,compiler,location}){
    try {open((await api.post('/projects',{name,template,compiler,location})).data.data);}
    catch(e){await dialog.alert({title:'Project not created',message:e.response?.data?.message||'Check the local project folder.'});}
  }
  const quickRoot=React.useRef(null);
  useEffect(()=>{
    const away=e=>{if(!quickRoot.current?.contains(e.target))show(false)}
    document.addEventListener('pointerdown',away)
    return ()=>document.removeEventListener('pointerdown',away)
  },[]);

  const [quick,show]=useState(false);
  const [pos,move]=useState(0);
  

  const picker=React.useRef(null);
  const found=matchingProjects(desk.documents,query);
  useEffect(()=>{const reset=()=>{setQuery('');show(false);move(0)};
    window.addEventListener('folia:folder',reset);return()=>window.removeEventListener('folia:folder',reset)},[]);
  useEffect(()=>{
    const key=e=>{
      if(picker.current&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'&&!step&&!browse){
        e.preventDefault();picker.current?.focus();show(!trash);move(0)
      }
      if(e.key==='Escape'&&!e.isComposing&&(quick||query)&&!step&&!browse)exitSearch()
    }
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key)
  },[quick,step,browse,trash,query]);
  useEffect(()=>{if(quick)picker.current?.focus()},[quick]);
  useEffect(()=>{document.getElementById('pick-'+pos)?.scrollIntoView({block:'nearest'})},[pos]);
  const exitSearch=()=>{show(false);move(0);setQuery('');picker.current?.blur()};
  const onKey=e=>{
    if(e.nativeEvent.isComposing)return;
    if(e.key==='Tab'){show(false);return}
    if(!quick||trash)return;
    const action=quickAction(e.key,found,pos,e.nativeEvent.isComposing)
    if(!action)return
    e.preventDefault();
    if(action.project)open(action.project)
    else if(action.close){e.stopPropagation();exitSearch()}
    else move(action.index)
  };
  return <main className="study">
    <style>{libraryStyle}</style>
    <aside className="study-side">
      <div className="pen-brand" aria-label="Folia"><img src="/folia.svg" width="27" height="27" alt=""/><span>Folia</span></div>
      <button className="primary-ink" onClick={openCreate}><Plus size={17}/>New project<kbd>⌘ T</kbd></button>
      <div className="study-links">
        <Link {...desk.moves.target('')} to="/app/projects" onClick={()=>{exitSearch();desk.selectFolder('')}} aria-current={!folder&&/projects|dashboard/.test(location.pathname)?'page':undefined}><BookOpen/>Library</Link>
        <button onClick={()=>setBrowse(true)}><FolderOpen/>Open folder</button>
        <button onClick={()=>setStep('upload')}><Archive/>Import ZIP or TeX</button>
        <button onClick={copyFolder}><FolderInput/>Import folder</button>
      </div>
      <LibraryTree/>
      <footer><Link to="/app/trash" onClick={exitSearch} aria-current={trash?'page':undefined}><Trash2/>Trash</Link>
      <Link to="/app/about" onClick={exitSearch} title="About Folia"><Info/></Link>
      <button onClick={toggleTheme} title={isDark?'Light appearance':'Dark appearance'}>{isDark?<Sun/>:<Moon/>}</button></footer>
    </aside>
    <section className="study-scroll">
      <div className="study-body">
      {!location.pathname.includes('about')&&<div className="folia-home">
        <div className="folia-logo" aria-label="Folia">Folia</div>
        <div className="search-anchor" ref={quickRoot}>
          <div className="folia-search">
            <Search size={19}/>
            <input type="search" ref={picker} aria-label="Search projects" role="combobox" aria-expanded={quick} aria-controls="quick-list" aria-activedescendant={quick?'pick-'+pos:undefined} placeholder={trash?'Search trash':'Search projects'} value={query} onFocus={()=>{show(!trash);move(0)}} onBlur={e=>{if(!quickRoot.current?.contains(e.relatedTarget))show(false)}} onClick={()=>show(!trash)} onChange={e=>{setQuery(e.target.value);show(!trash);move(0)}} onKeyDown={onKey}/>
            {quick||query?<button onMouseDown={e=>e.preventDefault()} title="Clear and close search" onClick={exitSearch}><X size={16}/></button>:<kbd>⌘ K</kbd>}
          </div>
          {quick&&!trash&&<section className="quick-open" aria-label="Quick open">
     <p>{query?'Results':'Recent projects'}</p>
     <div id="quick-list" role="listbox">{found.map((p,i)=><button tabIndex={-1} role="option" aria-selected={i===pos} id={'pick-'+i} key={p.id} onMouseMove={()=>move(i)} onMouseDown={e=>e.preventDefault()} onClick={()=>open(p)}><FileText size={17}/><strong>{p.name}</strong><small>{p.parentFolder?p.parentFolder+' / ':''}{p.folderName&&p.folderName!==p.name?p.folderName:p.main_file}</small>{i===pos&&<CornerDownLeft size={16}/>}</button>)}
     {!found.length&&<p>No matching projects</p>}</div>
     <footer><ArrowUp/><ArrowDown/> Navigate <CornerDownLeft/> Open</footer></section>}
        </div></div>}
        <Outlet context={{query,setQuery,openCreate,trash,desk,folder}}/>
      </div>
    </section>
    {browse&&<FolderPicker value={folder} openProject onPick={open} close={()=>{setBrowse(false);desk.refresh()}}/>}
    {step && <CreateProjectModal initialFolder={folder} isOpen initialStep={step} onClose={()=>{setStep('');desk.refresh()}} onCreate={create} onImported={open}/>}
  </main>
}