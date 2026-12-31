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
      <div className="pen-brand" aria-label="Folia">
       <svg viewBox="0 0 32 36" width="27" height="32" fill="currentColor" aria-hidden="true">
         <path d="M4.5 26.9C3.1 20.6 5 13.5 11.3 9.8 16.7 6.6 23.8 6 29 1.8c-.8 7.5-1.7 13.1-5.5 17.8l-6.8 1.6 4.4 1.3c-3 2.8-7.3 4.6-13.1 4.8 4.6-7.7 9.8-12.9 15.3-17.5C15.6 14 9.4 19.9 4.5 26.9Z"/>
         <path d="M2.2 34.2 5 27.4c3-4.9 8.1-10 12.3-12.5C10 21.5 7 27.1 5.8 31.2Z"/>
       </svg><span>Folia</span>
      </div>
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
        <div className="folia-logo" aria-label="Folia">Fol<i>ı</i>a
          <svg viewBox="0 0 112 90" aria-hidden="true">
            <path d="M41 76C46 53 51 43 69 32" fill="none" stroke="#236a44" strokeWidth="3.5" strokeLinecap="round"/>
            <path d="M51 50C47 21 81 25 96 7C97 32 82 55 51 50Z" fill="#25804f"/>
            <path d="M51 50Q77 45 96 7Q77 29 51 50" fill="#5eb86a"/>
            <path d="M44 65C44 37 21 43 13 25Q8 54 44 65" fill="#84be66"/>
            <path d="M41 64Q27 54 22 42M50 52Q61 38 78 29" fill="none" stroke="#eaf7c9" strokeWidth="2" strokeLinecap="round"/>
            <circle cx="28" cy="17" r="3" fill="#d69d38"/><path d="M104 30v12m-6-6h12" stroke="#86be83" strokeWidth="2.6" strokeLinecap="round"/>
          </svg>
        </div>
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