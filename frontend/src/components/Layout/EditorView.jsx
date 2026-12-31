// Modified by the Folia project, 2026-12-31. See CHANGES.
import FoliaGlyph from '../Common/FoliaGlyph.jsx';
// Folia 1.4 • 2026-12-30
import InsertPanel from '../Editor/InsertPanel.jsx';
import WritingPanel from '../Editor/WritingPanel.jsx';
import {Sparkles} from 'lucide-react';
/* Folia 1.3 • modified 2026-12-30 • see CHANGES */
import DocumentTabs,{stateKey,tabsKey,restoreTabs} from './DocumentTabs.jsx';
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import ProjectSearch from './ProjectSearch.jsx';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import SplitPane from './SplitPane.jsx';
import Sidebar from './Sidebar.jsx';
import LatexEditor from '../Editor/LatexEditor.jsx';
import EditorToolbar from '../Editor/EditorToolbar.jsx';
import { countWords } from '../Editor/wordCount.js';
import PdfViewer from '../Preview/PdfViewer.jsx';
import CompilationLog from '../Preview/CompilationLog.jsx';
import api from '../../services/api.js';
import { editorClientId, projectFileUrl } from '../../services/files.js';
import { createSaveTracker, createUnsavedStorage } from '../../services/saveTracker.js';
import { Menu, FileCode, Search, History, Settings, X } from 'lucide-react';
import ProjectSettingsModal from '../Projects/ProjectSettingsModal.jsx';
import { useSettingsStore } from '../../store/settingsStore.js';
import { useDialog } from '../Common/DialogProvider.jsx';
import HistoryPanel from '../History/HistoryPanel.jsx';
import StatusBar from './StatusBar.jsx';
import { createCursorStore } from './cursorStore.js';
import { downloadFile } from '../../services/desktop.js';

// The overlay never takes the editor selection or intercepts divider drags outside its disc.
function EdgeJump({editor,jump}){
  const btn=useRef(null);
  useEffect(()=>{
    let frame=0;
    const handle=document.querySelector('.split-handle'),button=btn.current;
    if(!handle||!button)return;
    function refresh(){
      frame=0;
      const y=editor.current?.selectionY?.();
      const box=handle.getBoundingClientRect();
      button.hidden=y==null||!box.width||!document.querySelector('[data-page] canvas');
      if(button.hidden)return;
      button.style.top=y+'px';
      button.style.left=(box.left+box.width/2)+'px';
    }
    function schedule(){if(!frame)frame=requestAnimationFrame(refresh)}
    const resize=new ResizeObserver(schedule);
    resize.observe(handle.parentElement);resize.observe(handle.previousElementSibling);
    const paint=new MutationObserver(schedule);
    paint.observe(handle.nextElementSibling,{childList:true,subtree:true});
    const events=['folia:range','scroll','focusin','focusout','pointerup','resize'];
    for(const name of events)window.addEventListener(name,schedule,true);
    schedule();
    return ()=>{resize.disconnect();paint.disconnect();cancelAnimationFrame(frame);
      for(const name of events)window.removeEventListener(name,schedule,true)};
  },[editor]);
  return <button ref={btn} hidden type="button" className="edge-jump" title="Show selection in PDF"
    onMouseDown={e=>e.preventDefault()} onClick={jump}>
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 8h11M8 3l5 5-5 5"/></svg>
  </button>;
}

const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp'];
const PDF_EXTS = ['.pdf'];

// "methods.tex", or "methods.tex · chapters" when another open tab has the same name
function tabLabel(tab, tabs) {
  const name = tab.split('/').pop();
  const clash = tabs.some((other) => other !== tab && other.split('/').pop() === name);
  if (!clash) return name;
  const folder = tab.includes('/') ? tab.slice(0, tab.lastIndexOf('/')) : 'project root';
  return `${name} · ${folder}`;
}

function getFileType(filePath) {
  if (!filePath) return 'text';
  const ext = filePath.slice(filePath.lastIndexOf('.')).toLowerCase();
  if (IMAGE_EXTS.includes(ext)) return 'image';
  if (PDF_EXTS.includes(ext)) return 'pdf';
  if (ext === '.eps') return 'eps'; // browsers cannot draw PostScript
  if (ext === '.otf' || ext === '.ttf') return 'font'; // used by fontspec at compile time
  return 'text';
}

// The editor works with "\n" line ends, whatever the file has on disk (the
// server writes a file back with the line ends it had). Text from disk is
// compared with text from the editor, so both must be in the same form.
const toEditorText = (text) => (typeof text === 'string' ? text.replace(/\r\n?/g, '\n') : text);

export default function EditorView() {
  const { id } = useParams();
  const location = useLocation();
  const dialog = useDialog();
  const [project, setProject] = useState(null);
  const [projectLoadError, setProjectLoadError] = useState(null);
  const [showProjectSettings, setShowProjectSettings] = useState(false);
  const [readyTabs,ready]=useState(false);
  const [,redraw]=useState(0);
  const [openTabs, setOpenTabs] = useState([]);
  const { autoCompile } = useSettingsStore();
  const [activeFile, setActiveFile] = useState('main.tex');
  const [content, setContent] = useState('');
  // Bumped on every file load, so the editor swaps documents even when two
  // files hold identical text (otherwise undo history would leak between them).
  const [loadKey, setLoadKey] = useState(0);
  const [fileSrc, setFileSrc] = useState(null); // for image/pdf src URL
  const [loading, setLoading] = useState(true);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [sidebarMode, setSidebarMode] = useState('source');
  const [projectContentVersion, setProjectContentVersion] = useState(0);
  const [treeVersion, setTreeVersion] = useState(0); // reloads the file tree only
  // The open file could not be read: { path, message, unreadable }.
  const [fileLoadError, setFileLoadError] = useState(null);
  const [workspaceMode, setWorkspaceMode] = useState(() => {
    const saved = localStorage.getItem('texowl-workspace-layout');
    return ['split', 'source', 'pdf'].includes(saved) ? saved : 'split';
  });
  const [focusMode, setFocusMode] = useState(false);

  const [compiling, setCompiling] = useState(false);
  const compilingRef = useRef(false);
  const setCompilingSafe = (v) => { compilingRef.current = v; setCompiling(v); };
  // Starts at 1 so a previously compiled PDF is restored when reopening a
  // project (the viewer treats a 404 fetch as "nothing yet" gracefully).
  const [pdfVersion, setPdfVersion] = useState(1);
  const [compiledFile, setCompiledFile] = useState(null);
  const [compiledDraft, setCompiledDraft] = useState(false);
  const [compiledScope, setCompiledScope] = useState(null);
  const [compileScopeInfo, setCompileScopeInfo] = useState({ scopes: [], reason: null });
  useEffect(()=>{
    const unavailable=()=>{
      useSettingsStore.getState().setPref('spell',false);
      dialog.alert({title:'Offline dictionary unavailable',message:'Spelling is off. The macOS English word list could not be read.'});
    };
    window.addEventListener('ol:no-dictionary',unavailable);
    return()=>window.removeEventListener('ol:no-dictionary',unavailable);
  },[dialog]);
  const [assistantOpen,toggleAssistant]=useState(false);
  const [engine,setEngine]=useState('');
  const [syncNotice,setSyncNotice]=useState('');
  const syncEpoch=useRef(0), syncTimer=useRef(null);
  function announceSync(text){
    setSyncNotice(text);clearTimeout(syncTimer.current);
    syncTimer.current=setTimeout(()=>setSyncNotice(''),9000);
  }
  async function fromSelection({points,text}){
    const epoch=++syncEpoch.current;
    const answers=await Promise.all(points.map(async params=>{
      try{return (await api.get('/projects/'+id+'/synctex/edit',{params})).data.data}catch{return null}
    }));
    if(epoch!==syncEpoch.current)return;
    const valid=answers.filter(a=>a?.file&&a.line>0);
    if(!valid.length){announceSync('No SyncTeX source · recompile to refresh');return}
    const file=valid[0].file;
    const lines=valid.filter(a=>a.file===file).map(a=>Number(a.line));
    const partial=lines.length!==points.length||new Set(valid.map(a=>a.file)).size>1||text.length>=10000;
    showSourceLine(file,lines[0],{pdfSelection:{lines,text,partial},done:mark=>{
      if(epoch===syncEpoch.current)announceSync((mark.approx?'Approximate · ':'Text match · ')+file+' · '+mark.l+(mark.r!==mark.l?'–'+mark.r:''));
    }});
  }
  const [showLogs, setShowLogs] = useState(false);
  const [picker,showInsert]=useState(null);
  function requestInsert(kind,button){
    if(!['table','figure','math','symbols','list'].includes(kind)){editorApiRef.current?.runCommand(kind);return}
    const anchor=editorApiRef.current?.insertAnchor?.()
    if(!anchor?.file?.toLowerCase().endsWith('.tex')){announceSync('Choose a .tex file in Code Editor first.');return}
    const trigger=button||document.querySelector('[data-insert-menu]')||document.querySelector('[data-insert-tool="'+kind+'"]')
    if(!trigger)return
    showInsert(previous=>previous?.kind===kind?null:{kind,anchor,button:trigger})
  }
  function closeInsert(restore){
    showInsert(null);
    if(restore)requestAnimationFrame(()=>editorApiRef.current?.focusSource?.())
  }
  useEffect(()=>{showInsert(null)},[activeFile,id]);
  const [logs, setLogs] = useState([]);
  // Package files the last compile could not find (see MissingPackagesCard)
  const [missingFiles, setMissingFiles] = useState([]);
  const [compileCount, setCompileCount] = useState(0); // remounts the card per compile
  const [completionIndex, setCompletionIndex] = useState(null);

  const editorApiRef = useRef(null);
  // The cursor position, read by the status bar only (see cursorStore.js).
  const [cursorStore] = useState(createCursorStore);
  const pdfViewerRef = useRef(null);
  // The project's history generation, once the server has told it (null
  // until then: a save sent before carries none, so the server cannot take
  // another project's number for an out-of-date one).
  const historyGenerationRef = useRef(null);

  const refreshCompletionIndex = useCallback(async () => {
    try {
      const res = await api.get(`/projects/${id}/files/completion-index`);
      setCompletionIndex(res.data.data);
    } catch (error) {
      console.error('Failed to load project completions', error);
    }
  }, [id]);

  // Track active file rigidly for debouncer
  const activeFileRef = useRef(activeFile);
  useEffect(() => {
    activeFileRef.current = activeFile;
    setUnsaved(trackerRef.current?.pendingText(activeFile) != null);
  }, [activeFile]);

  // Keep the open file's tab in view when there are more tabs than fit.
  const tabStripRef = useRef(null);
  useEffect(() => {
    tabStripRef.current?.querySelector('[data-active-tab]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeFile, openTabs.length]);

  // The file whose text `content` holds right now. It is null while a file
  // is loading (when `content` still holds the previous file) and after a
  // failed load, so that text is never saved under another file's name.
  const contentPathRef = useRef(null);

  // Auto-save. Every edit is tracked until the disk has it by one save
  // tracker per project (services/saveTracker.js). The editor tells it what
  // happens (typed, file loaded, renamed, leaving...) and shows what it
  // reports; no other code here decides whether an edit may be forgotten.
  const [lastSaved, setLastSaved] = useState(null);
  // Set while an edit could not be written to disk; cleared once it lands.
  const [saveProblem, setSaveProblem] = useState(null);
  // False when the server will never accept the text (too large...): it is
  // marked as not saved, and not sent again until it changes.
  const [saveRetrying, setSaveRetrying] = useState(true);
  // The open file has text the disk does not have yet (for the status bar).
  const [unsaved, setUnsaved] = useState(false);
  // The last compile ended with errors (shown in the toolbar when the PDF
  // pane, where the log is, is hidden).
  const [compileFailed, setCompileFailed] = useState(false);
  const trackerRef = useRef(null);
  const saveEventsRef = useRef({}); // what to do when the tracker reports; set further down
  const socketRef = useRef(null); // { ws, replies: Map(seq -> resolve) }
  useEffect(() => {
    const failed = (status, message) => ({
      type: 'failed',
      status,
      message: message || 'Folia could not reach its local server.',
    });
    // The server's answer to a save over HTTP, as the tracker expects it.
    const outcomeOf = (status, data) => {
      if (status >= 200 && status < 300) return { type: 'saved', version: data?.version };
      if (status === 409 && data?.conflict) return { type: 'conflict', reason: data.conflict, version: data.version };
      return failed(status, data?.message);
    };

    const transport = async (request, { http, keepalive }) => {
      const body = {
        content: request.content,
        baseVersion: request.baseVersion,
        clientId: editorClientId,
        force: request.force,
        // "Keep my version": the version of the file it replaces.
        overVersion: request.overVersion,
      };
      const url = projectFileUrl(id, request.path);
      if (keepalive) {
        // The page may be closing: a normal request can be cut off, one with
        // keepalive is finished by the browser (for bodies up to about 64 KB,
        // counted in bytes: accented and non-Latin text takes more than one
        // per character).
        const text = JSON.stringify(body);
        if (new TextEncoder().encode(text).length < 60000) {
          let res = null;
          try {
            res = await fetch(`${api.defaults.baseURL}${url}`, {
              method: 'PUT',
              keepalive: true,
              headers: { 'Content-Type': 'application/json', 'X-TexOwl': '1' },
              body: text,
            });
          } catch { /* refused by the browser: sent the normal way below */ }
          if (res) return outcomeOf(res.status, await res.json().catch(() => null));
        }
      }
      // Autosaves use the socket when it is open. A forced save goes over
      // HTTP: the server then keeps the text it replaces in History.
      const link = socketRef.current;
      if ((!http || keepalive) && !request.force && link?.ws.readyState === WebSocket.OPEN) {
        link.ws.send(JSON.stringify({
          type: 'save',
          projectId: id,
          path: request.path,
          seq: request.seq,
          generation: historyGenerationRef.current ?? undefined,
          ...body,
        }));
        return new Promise((resolve) => link.replies.set(request.seq, resolve));
      }
      try {
        const res = await api.put(url, body);
        return outcomeOf(res.status, res.data);
      } catch (error) {
        return error.response ? outcomeOf(error.response.status, error.response.data) : failed();
      }
    };

    const readFile = async (path) => {
      try {
        const res = await api.get(projectFileUrl(id, path));
        return typeof res.data?.data === 'string'
          ? { found: true, content: toEditorText(res.data.data), version: res.data.version }
          : { found: false };
      } catch (error) {
        // No such file (or a folder has its name now).
        if (error.response && [400, 404].includes(error.response.status)) return { found: false };
        // There, but no longer text Folia can read.
        if (error.response?.status === 415) {
          return { found: true, unreadable: true, message: error.response.data?.message };
        }
        throw error; // the server is not reachable
      }
    };

    const report = (name) => (payload) => saveEventsRef.current[name]?.(payload);
    const tracker = createSaveTracker({
      transport,
      readFile,
      storage: createUnsavedStorage(id),
      onProgress: ()=>redraw(n=>n+1),
      onStatus: report('onStatus'),
      onSaved: report('onSaved'),
      onConflict: report('onConflict'),
      onRefused: report('onRefused'),
      onStale: report('onStale'),
      onNotFound: report('onNotFound'),
    });
    trackerRef.current = tracker;
    return () => {
      // Closing or switching project: unsaved text is kept in the browser and
      // sent once more; the next window of this project takes over from there.
      tracker.detach();
      if (trackerRef.current === tracker) trackerRef.current = null;
      setSaveProblem(null); // a problem of this project is not the next one's
    };
  }, [id]);

  // Load project metadata (main_file, compiler, name)
  useEffect(() => {
    let current = true; // false once another project was opened in this view
    Promise.all([api.get('/projects/'+id),api.get('/projects/'+id+'/files')])
      .then(([res,tree]) => {
        if (!current) return;
        const proj = res.data.data;
        setProject(proj);
        setProjectLoadError(null);
        // No main document (it was deleted): open nothing rather than a
        // made-up main.tex that does not exist.
        const main = proj.main_file || null;
        // A file opened from the computer ("Open with Folia") comes in the navigation state.
        const wanted = typeof location.state?.file === 'string' ? location.state.file : null;
        const session=restoreTabs(id,tree.data.data||[],main,wanted);
        setActiveFile(session.active);
        setOpenTabs(session.tabs);
        ready(true);
        if(!session.active)setLoading(false);
        // Edits an earlier window of this project kept in the browser; only
        // once the project is known to exist.
        trackerRef.current?.restore();
      })
      .catch((error) => {
        if (!current) return;
        // The project is gone: nothing kept for it can be saved anywhere.
        if (error.response?.status === 404) trackerRef.current?.abandon();
        setProjectLoadError(error.response?.status === 404
          ? 'This project does not exist. It may have been deleted, or the link is out of date.'
          : (error.response?.data?.message || 'Folia could not open this project. Check that Folia is running, then try again.'));
      });
    return () => { current = false; };
  }, [id]);

  useEffect(() => {
    let current = true; // false once another project was opened in this view
    historyGenerationRef.current = null; // the last project's number is not this one's
    api.get(`/projects/${id}/history/state`)
      .then((res) => {
        // A save may have told the generation already; that one is newer.
        if (current && historyGenerationRef.current == null) {
          historyGenerationRef.current = res.data.data.generation || 0;
        }
      })
      .catch((error) => console.error('Failed to initialize project history', error));
    return () => { current = false; };
  }, [id]);

  const refreshCompileScopes = useCallback(async () => {
    if (!project) return;
    try {
      const res = await api.get(`/compile/${id}/scopes`, {
        params: { file: project.main_file || 'main.tex' },
      });
      setCompileScopeInfo(res.data.data || { scopes: [], reason: null });
    } catch {
      setCompileScopeInfo({ scopes: [], reason: 'Document parts could not be inspected.' });
    }
  }, [id, project]);

  useEffect(() => {
    refreshCompileScopes();
  }, [refreshCompileScopes]);

  // Opening a file adds a tab (Overleaf-style)
  const openFile = (path) => {
    setOpenTabs((tabs) => (tabs.includes(path) ? tabs : [...tabs, path]));
    setActiveFile(path);
  };

  useEffect(()=>{
    if(!readyTabs||project?.id!==id)return;
    try{localStorage.setItem(tabsKey(id),JSON.stringify({tabs:openTabs,active:activeFile}))}catch{}
  },[id,project?.id,readyTabs,openTabs,activeFile]);
  const closeTab = async (path,kind='one')=>{
    if(!path)return;
    editorApiRef.current?.remember?.();
    const save=trackerRef.current;
    await save?.whenSettled(4000);
    if(save?.hasPending()||save?.hasProblem()){
      await dialog.alert({title:'Keep tabs open',message:'Resolve the pending save before closing tabs.'});return;
    }
    const next=kind==='all'?[]:kind==='others'?[path]:openTabs.filter(p=>p!==path);
    setOpenTabs(next);
    if(!next.includes(activeFile)){
      const i=Math.max(0,openTabs.indexOf(path));
      setActiveFile(next[Math.min(i,next.length-1)]||null);
    }
    if(!next.length){setContent('');setLoading(false);setFileLoadError(null);contentPathRef.current=null;}
  };
  useEffect(()=>{
    function cycle(offset){
      if(openTabs.length)setActiveFile(openTabs[(openTabs.indexOf(activeFile)+offset+openTabs.length)%openTabs.length]);
    }
    const keyboard=e=>{
      if(document.querySelector('[role=dialog]'))return;
      if(e.ctrlKey&&e.key==='Tab'){e.preventDefault();e.stopPropagation();cycle(e.shiftKey?-1:1)}
      if(e.metaKey&&e.shiftKey&&['BracketLeft','BracketRight'].includes(e.code)){e.preventDefault();cycle(e.code==='BracketLeft'?-1:1)}
      if(e.metaKey&&e.key.toLowerCase()==='w'&&!e.shiftKey){e.preventDefault();closeTab(activeFile)}
    };
    const native=e=>{if(!document.querySelector('[role=dialog]'))closeTab(activeFile)};
    window.addEventListener('ol:tab',native);window.addEventListener('keydown',keyboard,true);
    return()=>{window.removeEventListener('ol:tab',native);window.removeEventListener('keydown',keyboard,true)};
  });
  function remapCache(mapPath){
    editorApiRef.current?.remap?.(mapPath);
    for(const path of openTabs){
      const after=mapPath(path);if(path===after)continue;
      try{const old=stateKey(id,path),v=localStorage.getItem(old);
        if(after&&v)localStorage.setItem(stateKey(id,after),v);localStorage.removeItem(old);
      }catch{}
    }
  }
  // Tree renames/deletes must follow through into tabs + active file
  const handleFileRenamed = (oldPath, newPath, isFolder) => {
    const mapPath = (t) => {
      if(!t)return t;
      if (isFolder && t.startsWith(oldPath + '/')) return newPath + t.slice(oldPath.length);
      return t === oldPath ? newPath : t;
    };
    // Edits not yet on disk follow the rename, so they are never written
    // back under the old name (which would recreate the old file).
    remapCache(mapPath);
    trackerRef.current?.rename(mapPath);
    activeFileRef.current = mapPath(activeFileRef.current);
    if (contentPathRef.current) contentPathRef.current = mapPath(contentPathRef.current);
    setOpenTabs((tabs) => tabs.map(mapPath));
    setActiveFile((f) => mapPath(f));
    // The server moves the main document along with the file or folder.
    if (project?.main_file && mapPath(project.main_file) !== project.main_file) {
      setProject((p) => ({ ...p, main_file: mapPath(p.main_file) }));
    }
  };

  // newMain: the main document the server chose when the old one was deleted.
  const handleFileDeleted = (path, isFolder, newMain) => {
    const gone = (t) => t === path || (isFolder && t && t.startsWith(path + '/'));
    remapCache(p=>gone(p)?null:p);
    trackerRef.current?.drop(gone); // edits of a deleted file have nowhere to go
    let main = project?.main_file;
    if (newMain !== undefined || (main && gone(main))) {
      main = newMain || null;
      setProject((p) => (p ? { ...p, main_file: main } : p));
      refreshCompileScopes();
    }
    setOpenTabs((tabs) => {
      const next = tabs.filter((t) => !gone(t));
      if (next.length === 0 && main) next.push(main);
      if (gone(activeFile) || next.length === 0) {
        setActiveFile(next[0] || null);
      }
      return next;
    });
  };

  const handleSetMainFile = async (path) => {
    // A chapter or section file has no \documentclass and cannot compile alone.
    try {
      const res = await api.get(projectFileUrl(id, path));
      const text = typeof res.data?.data === 'string' ? res.data.data : '';
      const withoutComments = text.replace(/(^|[^\\])%.*$/gm, '$1');
      if (!/\\documentclass\s*[[{]/.test(withoutComments)) {
        const proceed = await dialog.confirm({
          title: `Use ${path.split('/').pop()} as the main document?`,
          message: 'This file has no \\documentclass, so it looks like part of a document (a chapter or section). Compiling it on its own will fail. The main document is usually the file that has \\documentclass and \\begin{document}.',
          confirmLabel: 'Use it anyway',
          cancelLabel: 'Cancel',
        });
        if (!proceed) return;
      }
    } catch { /* could not read it: let the server decide */ }
    try {
      const res = await api.put(`/projects/${id}`, { main_file: path });
      setProject(res.data.data);
    } catch (err) {
      await dialog.alert({
        title: 'Main document not changed',
        message: err.response?.data?.message || 'Failed to set the main document.',
        tone: 'danger',
      });
    }
  };

  // The project was deleted (elsewhere) while open: its edits have nowhere
  // to go. Forget them and say what happened.
  const projectGone = () => {
    trackerRef.current?.abandon();
    setSaveProblem(null);
    setProject(null);
    setProjectLoadError('This project was deleted, so the editor closed it. It may have been deleted in another window.');
  };

  // A save answered "not found": find out whether the whole project is gone.
  const checkProjectStillExists = () => {
    api.get(`/projects/${id}`).catch((error) => {
      if (error.response?.status === 404) projectGone();
    });
  };

  // Before a file is renamed, moved or deleted (or the app updates): write
  // what is waiting under its current name and wait, briefly, for saves on
  // their way.
  const flushBeforeFileChange = () => trackerRef.current?.whenSettled(4000) ?? Promise.resolve();

  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    let disposed = false;
    let retryTimer = null;

    const connect = () => {
      if (disposed) return;
      const ws = new WebSocket(wsUrl);
      // Saves sent over this socket that wait for their reply: seq -> resolve.
      const replies = new Map();
      const answer = (seq, outcome) => {
        const resolve = replies.get(seq);
        replies.delete(seq);
        resolve?.(outcome);
      };
      ws.onmessage = (event) => {
        let data;
        try { data = JSON.parse(event.data); } catch { return; }
        if (data.type === 'saved') {
          answer(data.seq, { type: 'saved', version: data.version, socket: true, generation: data.generation });
        }
        if (data.type === 'error') answer(data.seq, { type: 'failed', message: data.message });
        if (data.type === 'conflict') answer(data.seq, { type: 'conflict', reason: data.reason, version: data.version });
        // Deliberately rejected: the edit belonged to a restored-away version.
        if (data.type === 'stale') answer(data.seq, { type: 'stale', generation: data.generation });
      };
      // Back after a backend restart: write what could not be saved meanwhile.
      ws.onopen = () => trackerRef.current?.retryNow();
      // The socket is gone: saves it never answered count as failed (they
      // are kept and retried). Reconnect, or autosave would die silently.
      ws.onclose = () => {
        for (const seq of [...replies.keys()]) {
          answer(seq, { type: 'failed', message: 'Folia lost the connection to its local server.' });
        }
        if (!disposed) retryTimer = setTimeout(connect, 2000);
      };
      socketRef.current = { ws, replies };
    };
    connect();

    const handleWordCountReq = () => {
      const count = countWords(contentRef.current);
      dialog.alert({
        title: 'Document word count',
        message: `${count.toLocaleString()} ${count === 1 ? 'word' : 'words'} in the active file. Commands, comments and maths are not counted.`,
      });
    };
    window.addEventListener('texowl:request-word-count', handleWordCountReq);

    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      socketRef.current?.ws.close(); // legal in any readyState, incl. CONNECTING
      window.removeEventListener('texowl:request-word-count', handleWordCountReq);
    };
  }, [dialog, id]);

  // Keep latest content readable from stable event handlers
  const contentRef = useRef(content);
  useEffect(() => { contentRef.current = content; }, [content]);

  // Auto-compile (Overleaf's "autocompile"): after each autosave lands,
  // trigger a compile unless one is already running.
  // It waits for a 2-second pause in saves, and a save during a compile
  // queues one more compile for when it ends, so fast typing does not start a
  // compile per keystroke burst (or run into the compile rate limit).
  const autoCompileRef = useRef(null);
  const autoCompileTimerRef = useRef(null);
  const autoCompileAgainRef = useRef(false);
  useEffect(() => {
    autoCompileRef.current = autoCompile
      ? () => {
        clearTimeout(autoCompileTimerRef.current);
        autoCompileTimerRef.current = setTimeout(() => {
          if (compilingRef.current) autoCompileAgainRef.current = true;
          // The compile of the render current THEN, not of the one that set
          // this timer two seconds earlier.
          else headerCompileRef.current?.();
        }, 2000);
      }
      : null;
  });
  useEffect(() => () => clearTimeout(autoCompileTimerRef.current), []);

  useEffect(() => {
    if (!project || !activeFile) return;
    // Write the edit still waiting for autosave now: it belongs to the file
    // being left (the save carries its own path, so it cannot land on the
    // incoming file).
    trackerRef.current?.flush();
    let cancelLoad = null;
    const fileType = getFileType(activeFile);
    setLoading(true);
    setLastSaved(null);
    setFileSrc(null); // Reset binary src
    setFileLoadError(null);

    contentPathRef.current = null;
    if (fileType === 'text') {
      const requested = activeFile;
      // A response for a file the user has already left is dropped: its text
      // must not appear (and then be saved) under the file now open. The
      // same for a file of the project open before, whatever its name.
      let superseded = false;
      const stillWanted = () => !superseded && activeFileRef.current === requested;
      cancelLoad = () => { superseded = true; };
      api.get(projectFileUrl(id, requested))
        .then(res => {
          if (!stillWanted()) return;
          contentPathRef.current = requested;
          // Text of this file that is not on disk yet (a save that failed or
          // is still on its way) is what the user last saw: the tracker hands
          // that back, so further typing builds on it and a change made
          // elsewhere meanwhile still raises the conflict question.
          const tracker = trackerRef.current;
          const diskText = toEditorText(res.data.data);
          setContent(tracker
            ? tracker.load(requested, res.data.version ?? null, diskText)
            : diskText);
          setLoadKey((key) => key + 1);
        })
        .catch(err => {
          if (!stillWanted()) return;
          console.error(`Failed to load ${requested}`, err);
          // No editor is shown for a file that could not be read: text typed
          // into a placeholder would look like the file and never be saved.
          setContent('');
          setFileLoadError({
            path: requested,
            // The file is there but is not text Folia can show (not UTF-8).
            unreadable: err.response?.status === 415,
            message: err.response?.data?.message
              || (err.response?.status === 404
                ? 'This file is no longer in the project.'
                : 'Folia could not read this file from its local server.'),
          });
          setLoadKey((key) => key + 1);
        })
        .finally(() => { if (stillWanted()) setLoading(false); });
    } else {
      // For image/pdf: build a direct URL to serve from backend
      setFileSrc(`${api.defaults.baseURL}${projectFileUrl(id, activeFile)}`);
      setLoading(false);
    }
    return () => cancelLoad?.();
  }, [id, activeFile, projectContentVersion, project]);

  // The desktop shell calls this before it stops the backend to install an
  // update (src-tauri/src/main.rs), then waits briefly.
  useEffect(() => {
    // Also used by the app menu before the project is copied or downloaded.
    window.texowlBeforeUpdate = () => {editorApiRef.current?.remember?.();return flushBeforeFileChange()};
    window.foliaCanMove=()=>!loading&&!compilingRef.current&&!trackerRef.current?.hasPending()&&!saveProblem;
    window.openLeafPending = () => trackerRef.current?.hasPending();
    return () => { delete window.texowlBeforeUpdate; delete window.openLeafPending; delete window.foliaCanMove; };
  });

  // Reloading or closing the window. Both events usually fire, and after
  // "beforeunload" the user may still choose to stay. The tracker keeps
  // everything unsaved in the browser, sends it, and forgets nothing, so it
  // does not matter how often or in which order these arrive.
  useEffect(() => {
    const onLeave = (event) => {
      const tracker = trackerRef.current;
      if (!tracker) return;
      // Edits that could not be written: ask before the page goes (a reload
      // still keeps them in the browser and sends them again).
      if (event.type === 'beforeunload' && tracker.hasProblem()) {
        event.preventDefault();
        event.returnValue = '';
      }
      tracker.leave();
    };
    window.addEventListener('pagehide', onLeave);
    window.addEventListener('beforeunload', onLeave);
    return () => {
      window.removeEventListener('pagehide', onLeave);
      window.removeEventListener('beforeunload', onLeave);
    };
  }, []);

  // The server will never accept this text (over the size limit, a name it
  // does not save): retrying cannot help, so say so once per file instead of
  // showing "Not saved" for ever. The text stays in the editor.
  const refusalsToldRef = useRef(0);
  const tellRefused = ({ path, status, message }) => {
    refusalsToldRef.current += 1;
    const name = path.split('/').pop();
    return dialog.alert(status === 413 ? {
      title: `${name} is too large to save`,
      message: `${message || 'This file is larger than Folia can save.'} Changes to this file are not saved. `
        + 'Make it smaller (for example, split it into files joined with \\input), or edit it in another program.',
      tone: 'danger',
    } : {
      title: `${name} cannot be saved`,
      message: `${message || 'Folia cannot save this file.'} Changes to this file are not saved.`,
      tone: 'danger',
    });
  };

  // The server refused a save because the file changed in another window or
  // program (or was deleted), or an edit kept by an earlier window no longer
  // fits the file. Ask which version to keep. The answer needs a click
  // (requireChoice): a key pressed while typing must not decide it.
  const answerConflict = async (tracker, { path, reason, restored, message }) => {
    if (reason === 'refused') {
      // Kept text that can never be written to its file. The clipboard is
      // the one way out that needs nothing from the file or the server.
      const copy = await dialog.confirm({
        title: `Unsaved edit of ${path} cannot be saved`,
        message: `Folia kept an edit of this file that was never saved, and it cannot be saved to the file now. ${message || ''} `
          + 'Copy your edit to the clipboard to keep it (paste it into a new file), or discard it.',
        confirmLabel: 'Copy my edit',
        cancelLabel: 'Discard my edit',
        tone: 'warning',
        requireChoice: true,
      });
      if (copy) {
        try {
          await navigator.clipboard.writeText(tracker.pendingText(path) ?? '');
        } catch {
          // Still kept: the question comes again.
          await dialog.alert({ title: 'Could not copy', message: 'Folia could not put your edit on the clipboard. It is still kept.', tone: 'danger' });
          return;
        }
      }
      await tracker.resolveConflict(path, 'theirs');
      if (trackerRef.current === tracker && path === activeFileRef.current) {
        setProjectContentVersion((version) => version + 1); // show the file as it is
      }
      return;
    }
    const deleted = reason === 'deleted';
    let dropMine;
    if (restored) {
      const useMine = await dialog.confirm({
        title: deleted ? `${path} was deleted` : `Unsaved edit of ${path}`,
        message: deleted
          ? 'Folia kept an edit of this file that was never saved, and the file has been deleted or renamed since. Save your edit as this file again, or discard it.'
          : 'Folia kept an edit of this file that was never saved, and the file has changed since. Use your edit to save it over the file as it is now (that version stays in History), or keep the file as it is and discard your edit.',
        confirmLabel: deleted ? 'Save my edit' : 'Use my edit',
        cancelLabel: deleted ? 'Discard my edit' : 'Keep the file as it is',
        tone: 'warning',
        requireChoice: true,
      });
      dropMine = !useMine;
    } else {
      // The main button keeps the typed text: that choice can be undone
      // (the other version stays in History), dropping the text cannot.
      const keepMine = await dialog.confirm({
        title: deleted ? `${path} was deleted` : `${path} changed elsewhere`,
        message: deleted
          ? 'This file was deleted or renamed outside this window, so your latest edit was not saved. Keep your version to save it again, or close the file.'
          : 'Another window or program changed this file since you opened it, so your latest edit was not saved. Keep your version to save it over theirs (theirs stays in History), or load theirs and drop your unsaved changes.',
        confirmLabel: 'Keep my version',
        cancelLabel: deleted ? 'Close the file' : 'Load their version',
        tone: 'warning',
        requireChoice: true,
      });
      dropMine = !keepMine;
    }
    if (dropMine) {
      await tracker.resolveConflict(path, 'theirs');
      if (trackerRef.current !== tracker) return; // another project is open by now
      if (deleted) {
        handleFileDeleted(path, false);
        setTreeVersion((version) => version + 1); // the file is gone from the tree
      } else if (path === activeFileRef.current) {
        setProjectContentVersion((version) => version + 1); // reload the file
      }
      return;
    }
    const outcome = await tracker.resolveConflict(path, 'mine');
    if (trackerRef.current !== tracker) return;
    if (outcome?.type === 'saved') {
      // The file is back in the tree; whatever else changed outside Folia
      // (a renamed file is a deleted one plus a new one) shows up as well.
      if (deleted) setTreeVersion((version) => version + 1);
    } else if (outcome?.type === 'failed' && !outcome.refused) {
      // Kept and retried until it lands.
      await dialog.alert({ title: 'Document not saved', message: outcome.message || 'Folia could not save the file.', tone: 'danger' });
    }
  };

  // One question at a time; conflicts that arrive meanwhile wait their turn.
  const askingConflictsRef = useRef(false);
  const askAboutConflicts = async () => {
    if (askingConflictsRef.current) return;
    askingConflictsRef.current = true;
    try {
      for (;;) {
        const tracker = trackerRef.current;
        const conflict = tracker?.conflicts()[0];
        if (!conflict) break;
        await answerConflict(tracker, conflict);
      }
    } finally {
      askingConflictsRef.current = false;
    }
  };

  // Labels, citations and document parts typed since the last save reach
  // autocomplete and the compile menu shortly after a save, not only on Ctrl+S.
  const indexTimerRef = useRef(null);
  useEffect(() => () => clearTimeout(indexTimerRef.current), []);

  // What the editor does when the save tracker reports something. Set on
  // every render so the handlers see the current state.
  saveEventsRef.current = {
    onStatus: ({ problem, retrying }) => {
      redraw(n=>n+1);
      setSaveProblem(problem);
      setSaveRetrying(retrying !== false);
      setUnsaved(trackerRef.current?.pendingText(activeFileRef.current) != null);
    },
    onSaved: ({ path, socket, generation }) => {
      if (socket && generation != null) historyGenerationRef.current = generation;
      if (path === activeFileRef.current) {
        setLastSaved(new Date().toISOString());
        setUnsaved(trackerRef.current?.pendingText(path) != null);
        // An autosave (not Ctrl+S, not the save a compile starts with).
        if (socket) autoCompileRef.current?.();
      }
      clearTimeout(indexTimerRef.current);
      indexTimerRef.current = setTimeout(() => saveEventsRef.current.refreshIndexes?.(), 3000);
    },
    refreshIndexes: () => {
      refreshCompletionIndex();
      refreshCompileScopes();
    },
    onConflict: () => { askAboutConflicts(); },
    onRefused: tellRefused,
    // The socket refused a save as sent for another generation of the
    // project. The tracker sends the text again over HTTP, where the file's
    // version decides (and the user is asked if the file really changed);
    // here only the number is learnt.
    onStale: ({ generation }) => {
      if (generation != null) historyGenerationRef.current = generation;
    },
    onNotFound: checkProjectStillExists,
  };

  const handleContentChange = (newContent) => {
    setContent(newContent);

    // The text belongs to the file open NOW; the tracker keeps it under that
    // path, so it can never follow the user to another file.
    const targetPath = activeFileRef.current;
    // Text that does not belong to the open file (still loading, or the
    // load-error placeholder) is never saved.
    if (!targetPath || contentPathRef.current !== targetPath) return;
    trackerRef.current?.edit(targetPath, newContent);
    setUnsaved(true);
  };

  const compileSeq = useRef(0);
  const stopRequested = useRef(false);
  const limitKey='folia.compileSeconds.'+id;
  const [seconds,limit]=useState(()=>{
    const n=Number(localStorage.getItem(limitKey));
    return [120,300,600,1200,1800].includes(n)?n:120;
  });
  function changeLimit(n){limit(n);localStorage.setItem(limitKey,String(n))}

  const handleCompile = async (opts = {}) => {
    if (compilingRef.current) return; // one in-flight compile per view
    stopRequested.current=false;
    const seq = ++compileSeq.current;
    setCompilingSafe(true);

    // Everything typed goes to disk first: the compile reads the files. The
    // tracker holds the newest text of every file; this function may belong
    // to an older render, so it hands over no text of its own. A save that
    // fails is kept and retried; the compile then runs on what is on disk.
    const tracker = trackerRef.current;
    if (tracker) {
      tracker.retryNow();
      await tracker.whenSettled(8000);
    }

    try {
      // Overleaf semantics: always compile the project's MAIN document
      if(stopRequested.current)return;
      let res = await api.post('/compile', {
        background:true,seconds,
        projectId: id,
        file: project?.main_file || undefined,
        clean: opts.clean || undefined,
        draft: opts.draft || undefined,
        scope: opts.scope || undefined,
      });
      const job=res.data.job;
      if(!job)throw Error('No job identifier');
      if(stopRequested.current)await api.post('/compile/'+id+'/stop');
      const until=Date.now()+(seconds+300)*1000;
      while(res.status===202){
        if(Date.now()>until)throw Error('No response before polling deadline.');
        await new Promise(resolve=>setTimeout(resolve,450));
        res=await api.get('/compile/'+id+'/jobs/'+job,{timeout:15000});
      }
      const {
        file, success, superseded, cancelled, timedOut, hasPdf, parsedLog, log, draft,
        scope, scopeWarnings, missingFiles: missing,
      } = res.data.data;

      if(res.data.data.engine)setEngine(res.data.data.engine+(res.data.data.cjkAdapter?' · CJK':''));
      if (superseded) return; // a newer compile is already running
      if (cancelled) {
        // Stopped with the Stop button: the last good PDF stays on screen.
        setLogs([{ type: 'warning', message: 'Compile stopped. The PDF shows the last finished compile.' }]);
        return;
      }
      setMissingFiles(success ? [] : (missing || []));
      if(timedOut)autoCompileAgainRef.current=false;
      setCompileFailed(!success); if (!success) setShowLogs(true);
      setCompileCount((n) => n + 1);
      // A project without a main document gets one chosen by the compile.
      if (file && !opts.scope) setProject((p) => (p && !p.main_file ? { ...p, main_file: file } : p));

      if (hasPdf) {
        setCompiledFile(file);
        setCompiledDraft(Boolean(draft));
        setCompiledScope(scope || null);
        setPdfVersion(v => v + 1); // triggers binary refetch
      }

      const partialWarnings = (scopeWarnings || []).map((message) => ({ type: 'warning', message }));
      if(timedOut)setLogs([...partialWarnings,{type:"error",message:"Stopped after "+seconds+" seconds. Check for loops or missing packages, then choose Compile options → Time limit and Recompile."},...(parsedLog||[])]);
      else if (!success && (!parsedLog || parsedLog.length === 0)) {
        setLogs([...partialWarnings, {
          type: 'error',
          message: timedOut
            ? 'Compilation timed out and was stopped.'
            : (log || 'Failed to compile. Check that TeX Live and latexmk are installed.'),
        }]);
      } else {
        setLogs([...partialWarnings, ...(parsedLog || [])]);
      }
      return res.data.data;
    } catch (err) {
      console.error(err);
      const msg = err.response?.data?.message
        || (typeof err.response?.data?.error === 'string' ? err.response.data.error : null)
        || (err.response ? `Compilation request failed (HTTP ${err.response.status}).` : 'Compilation request failed. Is the backend running?');
      setLogs([{ type: 'error', message: msg }]);
      setCompileFailed(true); setShowLogs(true);
    } finally {
      if (seq === compileSeq.current) setCompilingSafe(false);
      if (autoCompileAgainRef.current) {
        autoCompileAgainRef.current = false;
        autoCompileRef.current?.();
      }
    }
  };

  // The Stop button: ends the running compile (an endless loop would
  // otherwise run until the selected deadline).
  const handleStopCompile = async () => {
    stopRequested.current=true;autoCompileAgainRef.current=false;
    try {
      await api.post(`/compile/${id}/stop`);
    } catch (err) {
      console.error('Stop compile failed', err);
    }
  };

  const headerCompileRef = useRef(handleCompile);
  headerCompileRef.current = handleCompile;
  const saveShortcutRef = useRef(null); // set below, next to handleSave
  useEffect(() => {
    const toggleSidebar = () => setIsSidebarOpen((current) => !current);
    const searchEditor = () => editorApiRef.current?.runCommand('search');
    const openProjectSettings = () => setShowProjectSettings(true);
    const compileFromMenu = (event) => headerCompileRef.current?.(event.detail || {});
    const saveActive=()=>{
      if(!document.querySelector('[role=dialog]')&&window.frameElement?.getAttribute('aria-hidden')!=='true')
        saveShortcutRef.current?.();
    };
    window.addEventListener('folia:save',saveActive);
    const compileShortcut = (event) => {
      // While a dialog is open (rename, new file, project settings...) the
      // keys belong to the dialog, wherever the focus happens to be.
      const dialogOpen = Boolean(document.querySelector('[role=dialog]'));
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        if (dialogOpen) return;
        event.preventDefault();
        headerCompileRef.current?.();
      }
      // Ctrl+S: save the open file now (Help > Keyboard shortcuts). Never
      // the browser's "save page" window.
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 's') {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat&&!event.isComposing&&!dialogOpen) saveActive();
      }
    };
    window.addEventListener('texowl:toggle-sidebar', toggleSidebar);
    window.addEventListener('texowl:search-editor', searchEditor);
    window.addEventListener('texowl:project-settings', openProjectSettings);
    window.addEventListener('texowl:compile', compileFromMenu);
    // Files changed on disk by Folia itself (cloud sync import): reload them
    const filesChanged = () => {
      trackerRef.current?.dropWaiting(); // typed on top of files that were just replaced
      setProjectContentVersion((version) => version + 1);
      setTreeVersion((version) => version + 1);
    };
    window.addEventListener('texowl:project-files-changed', filesChanged);
    window.addEventListener('keydown', compileShortcut,true);
    return () => {
      window.removeEventListener('texowl:toggle-sidebar', toggleSidebar);
      window.removeEventListener('texowl:search-editor', searchEditor);
      window.removeEventListener('texowl:project-settings', openProjectSettings);
      window.removeEventListener('texowl:compile', compileFromMenu);
      window.removeEventListener('texowl:project-files-changed', filesChanged);
      window.removeEventListener('keydown', compileShortcut,true);
      window.removeEventListener('folia:save',saveActive);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('texowl-workspace-layout', workspaceMode);
  }, [workspaceMode]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('texowl:focus-mode-change', { detail: { active: focusMode } }));
  }, [focusMode]);

  useEffect(() => () => {
    window.dispatchEvent(new CustomEvent('texowl:focus-mode-change', { detail: { active: false } }));
  }, []);

  useEffect(() => {
    const toggleFocusShortcut = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'm') {
        event.preventDefault();
        // While a dialog is open the keys belong to it.
        if (document.querySelector('[role=dialog]')) return;
        setFocusMode((current) => !current);
      }
    };
    window.addEventListener('keydown', toggleFocusShortcut);
    return () => window.removeEventListener('keydown', toggleFocusShortcut);
  }, []);

  const manualSave=useRef(null);
  const handleSave = async () => {
    if (!activeFile || getFileType(activeFile) !== 'text') return; // no file open: nothing to save
    if (contentPathRef.current !== activeFile) return; // still loading: nothing of this file to save
    const tracker = trackerRef.current;
    if (!tracker) return;
    const told = refusalsToldRef.current;
    const request=tracker.saveNow(activeFile);
    if(manualSave.current===request)return;
    manualSave.current=request;
    const outcome=await request;
    if(manualSave.current===request)manualSave.current=null;
    if(tracker!==trackerRef.current||activeFile!==activeFileRef.current)return;
    if (outcome.type === 'saved') {
      clearTimeout(indexTimerRef.current);
      await Promise.all([refreshCompileScopes(), refreshCompletionIndex()]);
    } else if (outcome.type === 'failed' && !outcome.refused) {
      // Kept and retried until it lands.
      await dialog.alert({
        title: 'Document not saved',
        message: outcome.message || 'Folia could not save the active document.',
        tone: 'danger',
      });
    } else if ((outcome.refused || outcome.state === 'refused') && refusalsToldRef.current === told) {
      // Refused before and said so then; Ctrl+S asks again, so say it again.
      await tellRefused({ path: activeFile, status: outcome.status ?? 413, message: outcome.message });
    }
    // A conflict is asked about by the conflict question.
  };
  saveShortcutRef.current = handleSave;

  // --- SyncTeX inverse search: double-click in PDF -> source line ---
  // `clicked`: the word under the click and its neighbours, as the PDF shows
  // them; the editor looks for it near the line SyncTeX gives.
  const handleSyncEdit = async (position, clicked) => {
    try {
      // The position is as the viewer shows the page; for a page shown
      // turned (a landscape page) it says how, and the server allows for it.
      const res = await api.get(`/projects/${id}/synctex/edit`, { params: position });
      const { file, line } = res.data.data;
      if (!file) return; // location resolved to a class/package file
      showSourceLine(file, line, clicked);
    } catch (err) {
      // 404 = not compiled yet / no mapping at that spot - silently ignore
      if (err.response?.status !== 404) console.error('SyncTeX edit failed', err);
    }
  };

  // Compile log entry clicked: open its file and go to the line
  const handleLogJump = ({ file, line }) => {
    if (!file || line == null) return;
    showSourceLine(file, line);
  };

  // Go to a line of a project file (from a double-click in the PDF or a
  // click in the log). In the "PDF only" layout the editor is not on
  // screen: the layout goes back to split, or the jump would happen out of
  // sight.
  const showSourceLine = (file, line, clicked = null) => {
    const editorHidden = workspaceMode === 'pdf';
    if (editorHidden) setWorkspaceMode('split');
    if (!editorHidden && file === activeFileRef.current && contentPathRef.current === file) {
      editorApiRef.current?.scrollToLine(line, clicked);
    } else {
      pendingJumpLine.current = { line, clicked };
      // Gives the file its own tab, not just the editor content. For the
      // file already open, the jump runs once the editor is back.
      if (file !== activeFileRef.current) openFile(file);
    }
  };

  // Apply a pending jump once the newly opened file's content is in (and
  // the editor is on screen).
  const pendingJumpLine = useRef(null);
  const pendingJumpChar = useRef(null);
  useEffect(() => {
    if (loading || workspaceMode === 'pdf') return;
    if (pendingJumpLine.current != null) {
      const { line, clicked } = pendingJumpLine.current;
      pendingJumpLine.current = null;
      // The editor's own effects (which load the new text) have run before
      // this one, so the jump goes now: its scroll replaces the one of the
      // file switch instead of following it a moment later.
      if (editorApiRef.current) editorApiRef.current.scrollToLine(line, clicked);
      else setTimeout(() => editorApiRef.current?.scrollToLine(line, clicked), 50);
    } else if (pendingJumpChar.current != null) {
      const position = pendingJumpChar.current;
      pendingJumpChar.current = null;
      setTimeout(() => editorApiRef.current?.scrollToChar(position), 50);
    }
  }, [loading, content, workspaceMode]);

  // A heading clicked in the Structure tab. With only the PDF on screen the
  // editor comes back first, as for a click in the log.
  const showSourcePosition = (position) => {
    if (workspaceMode === 'pdf') {
      pendingJumpChar.current = position;
      setWorkspaceMode('split');
    } else {
      editorApiRef.current?.scrollToChar(position);
    }
  };

  // --- SyncTeX forward search: cursor line -> PDF position (Ctrl+Alt+J) ---
  const handleSyncView = async () => {
    const cursor = editorApiRef.current?.getCursorContext?.();
    if (!cursor?.line) return;
    try {
      const params = { file: activeFileRef.current, line: cursor.line };
      let res = await api.get(`/projects/${id}/synctex/view`, { params });
      // The line is on a page the viewer shows turned (a landscape page):
      // ask again for the place as it is on screen.
      const turned = pdfViewerRef.current?.turnedPage?.(res.data.data.page);
      if (turned) res = await api.get(`/projects/${id}/synctex/view`, { params: { ...params, ...turned } });
      // The words at the cursor let the viewer mark the word itself.
      pdfViewerRef.current?.jumpTo(res.data.data, cursor.words);
    } catch (err) {
      if (err.response?.status !== 404) console.error('SyncTeX view failed', err);
    }
  };
  // After a "current part" or draft compile the preview is another
  // document than the one SyncTeX knows: no jump, from the button, the
  // editor's menu or the shortcut alike.
  const jumpToPdf = compiledScope || compiledDraft ? null : handleSyncView;
  const jumpToPdfRef = useRef(jumpToPdf);
  jumpToPdfRef.current = jumpToPdf;

  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey && e.altKey && (e.key === 'j' || e.key === 'J')) {
        if (document.querySelector('[role=dialog]')) return; // not behind a dialog
        e.preventDefault();
        jumpToPdfRef.current?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if(project?.name&&window.parent!==window)parent.postMessage({folio:'rename'},window.location.origin);
    if (project?.name) window.dispatchEvent(new CustomEvent('ol:title',{detail:project.name}));
  }, [project?.name]);
  useEffect(() => {
    const command = async ({detail}) => {
      if(detail==='rename'){
        const name=await dialog.prompt({title:'Rename project',label:'Project name',defaultValue:project?.name||'',confirmLabel:'Rename'});
        if(name?.trim()&&name.trim()!==project?.name){
          try{setProject((await api.put('/projects/'+id,{name:name.trim()})).data.data);}
          catch(err){await dialog.alert({title:'Rename failed',message:err.response?.data?.message||'Could not save name.'});}
        }
      } else if (detail === 'history' || detail === 'searchAll') {
        setSidebarMode(detail); setIsSidebarOpen(true);
      } else if(['table','symbols','math','list','figure'].includes(detail)){
        requestInsert(detail)
      } else if (detail === 'line') {
        const input=await dialog.prompt({title:'Go to line',label:'Line number',defaultValue:String(editorApiRef.current?.getCursorLine() || 1),confirmLabel:'Go'});
        if (input && /^[1-9][0-9]*$/.test(input)) showSourceLine(activeFile,Number(input));
      } else if (['split','pdf','source'].includes(detail)) setWorkspaceMode(detail);
      else if(detail==='focus') setFocusMode(v=>!v);
      else if(detail==='logs'){setShowLogs(v=>!v); if(workspaceMode==='source')setWorkspaceMode('split');}
      else editorApiRef.current?.runCommand(detail);
    };
    const key = e => {
      if(document.querySelector('[role=dialog]')) return;
      if((e.metaKey||e.ctrlKey)&&e.shiftKey&&e.key.toLowerCase()==='f'){e.preventDefault();e.stopPropagation();command({detail:'searchAll'});}
      if(e.ctrlKey&&e.key.toLowerCase()==='g'){e.preventDefault();e.stopPropagation();command({detail:'line'});}
    };
    window.addEventListener('ol:cmd',command);
    window.addEventListener('keydown',key,true);
    return ()=>{window.removeEventListener('ol:cmd',command);window.removeEventListener('keydown',key,true);};
  });
  const pdfUrl = `${api.defaults.baseURL}/projects/${id}/pdf?v=${pdfVersion}`
    + (compiledFile ? `&file=${encodeURIComponent(compiledFile)}` : '')
    + (compiledDraft ? '&draft=1' : '')
    + (compiledScope ? `&scope=${encodeURIComponent(compiledScope.id)}` : '');

  const currentCompileScope = compileScopeInfo.scopes?.find(
    (scope) => scope.files?.includes(activeFile),
  ) || null;

  const handleHistoryRestored = useCallback(async (result) => {
    historyGenerationRef.current = result.generation ?? historyGenerationRef.current;
    if (result.path) {
      // One file was restored. Only text typed on top of that file no
      // longer applies; the other files, and what was typed in them
      // meanwhile, stay as they are (the open one is not reloaded, so its
      // cursor and undo history stay too).
      trackerRef.current?.dropWaiting((path) => path === result.path);
      setTreeVersion((version) => version + 1);
      if (activeFileRef.current === result.path) setProjectContentVersion((version) => version + 1);
      await Promise.all([refreshCompletionIndex(), refreshCompileScopes()]);
      return;
    }
    trackerRef.current?.dropWaiting(); // typed on top of the version that was restored away

    const restoredFiles = result.files || [];
    const preferred = restoredFiles.includes(activeFileRef.current)
      ? activeFileRef.current
      : restoredFiles.includes(project?.main_file)
        ? project.main_file
        : restoredFiles.find((file) => file.toLowerCase() === 'main.tex')
          || restoredFiles.find((file) => file.toLowerCase().endsWith('.tex'))
          || activeFileRef.current;
    setOpenTabs((tabs) => {
      const remaining = tabs.filter((file) => restoredFiles.includes(file));
      return remaining.includes(preferred) ? remaining : [preferred, ...remaining];
    });
    setActiveFile(preferred);
    setProjectContentVersion((version) => version + 1);
    setTreeVersion((version) => version + 1);
    await Promise.all([refreshCompletionIndex(), refreshCompileScopes()]);
  }, [project?.main_file, refreshCompletionIndex, refreshCompileScopes]);

  if (projectLoadError && !project) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-surface p-6">
        <div className="max-w-md text-center space-y-4">
          <h1 className="text-lg font-semibold text-ink">Project not available</h1>
          <p className="text-sm text-muted">{projectLoadError}</p>
          <Link to="/app/dashboard" className="inline-block px-5 py-2 text-sm font-bold bg-accent text-accent-ink rounded-lg hover:bg-accent-hi transition-colors">
            Back to projects
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 flex flex-col bg-surface overflow-hidden">
    <div className="flex flex-row flex-1 min-h-0 min-w-0">

      {!focusMode && <nav aria-label="Tools" className="ide-rail flex flex-col gap-1 shrink-0">
        {['source','searchAll','history'].map((item,i)=><button key={item}
          aria-label={['File tree','Project search','History'][i]} title={['File tree','Project search (⌘⇧F)','History'][i]}
          aria-pressed={isSidebarOpen && sidebarMode===item}
          onClick={()=>{setIsSidebarOpen(!(isSidebarOpen&&sidebarMode===item));setSidebarMode(item);}}>
          <FoliaGlyph name={['description','search','history'][i]}/></button>)}
        <button title="Writing assistant" aria-label="Writing assistant" aria-pressed={assistantOpen} onClick={()=>toggleAssistant(v=>!v)}><Sparkles size={20} className="ai-star" strokeWidth={1.75}/></button>
        <button className="mt-auto" title="Keyboard shortcuts"   onClick={()=>dialog.alert({title:'Keyboard shortcuts',message:'⌘Enter  Recompile · ⌘S  Save · ⌘F  Find and replace · ⌘⇧F  Project search · Ctrl+G  Go to line · Ctrl+Alt+J  Go to PDF · ⌘⇧M  Focus mode'})}><FoliaGlyph name="help"/></button>
        <button title="Project settings" onClick={()=>setShowProjectSettings(true)}><FoliaGlyph name="settings"/></button>
      </nav>}
      {picker&&picker.anchor.file===activeFile&&<InsertPanel key={picker.kind} project={project} session={picker} close={closeInsert} commit={text=>{
        if(!editorApiRef.current?.applyTemplate(picker.anchor,picker.kind,text))return false
        closeInsert(true);return true
      }}/>}
      {/* 2. File tree sidebar: hidden, not unmounted, when collapsed
          (its window-event listeners serve the Header's File menu) */}
      {!focusMode && (
         <div className={`h-full border-r border-line z-10 transition-all ${isSidebarOpen ? '' : 'hidden'}`}>
            <div className={sidebarMode === 'source' ? 'h-full' : 'hidden'}>
              <Sidebar
                 key={`source-${treeVersion}`}
                 projectId={id}
                 activeFile={activeFile}
                 onSelectFile={openFile}
                 content={content}
                 onJumpToChar={showSourcePosition}
                 mainFile={project?.main_file}
                 onSetMainFile={handleSetMainFile}
                 onFileRenamed={handleFileRenamed}
                 onFileDeleted={handleFileDeleted}
                 onBeforeFileChange={flushBeforeFileChange}
                 onProjectFilesChanged={refreshCompletionIndex}
               />
            </div>
            {sidebarMode === 'searchAll' && <ProjectSearch id={id} active={activeFile} content={content} jump={showSourceLine}/>}
            {sidebarMode === 'history' && (
              <HistoryPanel projectId={id} onBeforeRestore={flushBeforeFileChange} onRestored={handleHistoryRestored} />
            )}
         </div>
      )}

      {/* 3. Core Working Environment */}
      <div className="flex flex-col flex-1 h-full min-w-0 bg-surface relative">
        <div className="relative flex-1 min-h-0 w-full overflow-hidden">
          {loading && (
             <div className="absolute inset-0 flex items-center justify-center text-muted bg-surface/70 z-20 backdrop-blur-sm">
               <span className="font-medium animate-pulse">Loading active file data...</span>
             </div>
          )}

          <SplitPane
            mode={workspaceMode}
            leftPanel={
               <div className="flex flex-col h-full bg-surface">
        <EditorToolbar part="source"
          onCompile={() => handleCompile()}
          onStopCompile={handleStopCompile}
          onCompileDraft={() => handleCompile({ draft: true })}
          onCompileScope={(scope, options = {}) => handleCompile({ scope: scope.id, ...options })}
          onCompileClean={() => handleCompile({ clean: true })}
          onSave={handleSave}
          onJumpToPdf={jumpToPdf}
          onEditorCommand={requestInsert}
          lastSaved={lastSaved}
          saveProblem={saveProblem}
          saveRetrying={saveRetrying}
          compileFailed={compileFailed}
          compiling={compiling}
          previewIsDraft={compiledDraft}
          previewScope={compiledScope}
          currentCompileScope={currentCompileScope}
          compileScopeCount={compileScopeInfo.scopes?.length || 0}
          compileScopeReason={compileScopeInfo.reason}
          workspaceMode={workspaceMode}
          onWorkspaceModeChange={setWorkspaceMode}
          focusMode={focusMode}
          onFocusModeChange={setFocusMode}
          onOpenPdf={() => downloadFile(pdfUrl+'&download=1')}
        />

        {workspaceMode!=='pdf'&&openTabs.length>0&&<DocumentTabs strip={tabStripRef} tabs={openTabs} setTabs={setOpenTabs} active={activeFile}
          select={setActiveFile} close={closeTab} dirty={p=>trackerRef.current?.pendingText(p)!=null}/>}
                 <div className="flex-1 overflow-auto min-h-0 bg-surface relative">
                   {(() => {
                     if (!activeFile) {
                       return (
                         <div className="flex items-center justify-center h-full bg-well p-6 text-sm text-muted">
                           No file is open. Choose a file in the project tree.
                         </div>
                       );
                     }
                     const fileType = getFileType(activeFile);
                     if (fileType === 'image') {
                       return (
                         <div className="flex items-center justify-center h-full bg-well p-6">
                           {fileSrc ? (
                             <div className="flex flex-col items-center gap-4 max-w-full">
                               <div className="text-muted text-xs uppercase tracking-widest font-bold mb-2">{activeFile}</div>
                               <img
                                 src={fileSrc}
                                 alt={activeFile}
                                 className="max-w-full max-h-[65vh] object-contain rounded shadow-2xl border border-line"
                               />
                             </div>
                           ) : (
                             <div className="text-muted animate-pulse">Loading image...</div>
                           )}
                         </div>
                       );
                     }
                     if (fileType === 'font') {
                       return (
                         <div className="flex items-center justify-center h-full bg-well p-6">
                           <div className="max-w-sm text-center space-y-3">
                             <div className="text-muted text-xs uppercase tracking-widest font-bold">{activeFile}</div>
                             <p className="text-ink font-semibold">Font file</p>
                             <p className="text-sm text-muted">
                               XeLaTeX and LuaLaTeX can load this font from the project with fontspec, for example {'\\setmainfont{'}{activeFile.split('/').pop()}{'}'}.
                             </p>
                             <a
                               href={`${api.defaults.baseURL}${projectFileUrl(id, activeFile)}?download=1`}
                               className="inline-block text-sm font-semibold text-accent hover:underline"
                             >
                               Download {activeFile.split('/').pop()}
                             </a>
                           </div>
                         </div>
                       );
                     }
                     if (fileType === 'eps') {
                       return (
                         <div className="flex items-center justify-center h-full bg-well p-6">
                           <div className="max-w-sm text-center space-y-3">
                             <div className="text-muted text-xs uppercase tracking-widest font-bold">{activeFile}</div>
                             <p className="text-ink font-semibold">EPS figure</p>
                             <p className="text-sm text-muted">
                               Browsers cannot show PostScript, so there is no preview here. LaTeX converts it to PDF when you compile, and it appears in the document as usual.
                             </p>
                             <a
                               href={`${api.defaults.baseURL}${projectFileUrl(id, activeFile)}?download=1`}
                               className="inline-block text-sm font-semibold text-accent hover:underline"
                             >
                               Download {activeFile.split('/').pop()}
                             </a>
                           </div>
                         </div>
                       );
                     }
                     if (fileType === 'pdf') {
                       return (
                         <div className="h-full w-full bg-well flex flex-col">
                           <div className="text-muted text-xs uppercase tracking-widest font-bold px-4 py-2 border-b border-line">{activeFile}</div>
                           {fileSrc ? (
                             <iframe
                               src={fileSrc}
                               title={activeFile}
                               className="flex-1 w-full border-0"
                             />
                           ) : (
                             <div className="flex-1 flex items-center justify-center text-muted animate-pulse">Loading PDF...</div>
                           )}
                         </div>
                       );
                     }
                     if (fileLoadError && fileLoadError.path === activeFile) {
                       return (
                         <div className="flex items-center justify-center h-full bg-well p-6">
                           <div className="max-w-md text-center space-y-3" role="alert">
                             <div className="text-muted text-xs uppercase tracking-widest font-bold">{activeFile}</div>
                             <p className="text-ink font-semibold">
                               {fileLoadError.unreadable ? 'This file cannot be shown here' : 'This file could not be opened'}
                             </p>
                             <p className="text-sm text-muted">{fileLoadError.message}</p>
                             {fileLoadError.unreadable ? (
                               <a
                                 href={`${api.defaults.baseURL}${projectFileUrl(id, activeFile)}?download=1`}
                                 className="inline-block text-sm font-semibold text-accent hover:underline"
                               >
                                 Download {activeFile.split('/').pop()}
                               </a>
                             ) : (
                               <button
                                 onClick={() => setProjectContentVersion((version) => version + 1)}
                                 className="inline-block text-sm font-semibold text-accent hover:underline"
                               >
                                 Try again
                               </button>
                             )}
                           </div>
                         </div>
                       );
                     }
                     // Default: text editor
                     return (
                       <LatexEditor projectId={id}
                         value={content}
                         loadKey={loadKey}
                         onChange={handleContentChange}
                         onCursorChange={cursorStore.set}
                         onJumpToPdf={jumpToPdf}
                         completionIndex={completionIndex}
                         activeFile={activeFile}
                         ref={editorApiRef}
                       />
                     );
                   })()}
                 </div>
               </div>
            }
            rightPanel={
              <div className="relative h-full w-full flex flex-col bg-well isolate">
                <div className="ol-bar ol-pdfbar">
        <EditorToolbar part="pdf" seconds={seconds} changeLimit={changeLimit}
          onCompile={() => handleCompile()}
          onStopCompile={handleStopCompile}
          onCompileDraft={() => handleCompile({ draft: true })}
          onCompileScope={(scope, options = {}) => handleCompile({ scope: scope.id, ...options })}
          onCompileClean={() => handleCompile({ clean: true })}
          onSave={handleSave}
          onJumpToPdf={jumpToPdf}
          onEditorCommand={(command) => editorApiRef.current?.runCommand(command)}
          lastSaved={lastSaved}
          saveProblem={saveProblem}
          saveRetrying={saveRetrying}
          compileFailed={compileFailed}
          compiling={compiling}
          previewIsDraft={compiledDraft}
          previewScope={compiledScope}
          currentCompileScope={currentCompileScope}
          compileScopeCount={compileScopeInfo.scopes?.length || 0}
          compileScopeReason={compileScopeInfo.reason}
          workspaceMode={workspaceMode}
          onWorkspaceModeChange={setWorkspaceMode}
          focusMode={focusMode}
          onFocusModeChange={setFocusMode}
          onOpenPdf={() => downloadFile(pdfUrl+'&download=1')}
        />

                  <button title="Errors and warnings" aria-pressed={showLogs} onClick={()=>setShowLogs(v=>!v)}><FoliaGlyph name="description"/>{logs.length || ''}</button>
                  <button title="Download PDF" onClick={()=>downloadFile(pdfUrl+'&download=1')}><FoliaGlyph name="download"/></button>
                  <div id="pdf-tools" className="ml-auto min-w-0"/>
                </div>
                <div className="flex-1 overflow-hidden relative">
                  <div className="absolute inset-0">
                    <PdfViewer
                      ref={pdfViewerRef}
                      pdfUrl={pdfUrl}
                      compiling={compiling}
                      onPick={compiledScope||compiledDraft?undefined:fromSelection}
                      onSyncEdit={compiledScope || compiledDraft ? undefined : handleSyncEdit}
                      onDownload={() => downloadFile(`${pdfUrl}&download=1`)}
                    />
                  </div>
                </div>
                {missingFiles.length > 0 && (
                  <div className="px-4 py-2 text-warn text-sm">Missing local TeX files: {missingFiles.map(m=>m.file).join(", ")}</div>
                )}
                 {showLogs && (logs.length ? <CompilationLog logs={logs} onJump={handleLogJump} /> : <div className="p-3 text-sm bg-surface">No errors or warnings.</div>)}
              </div>
            }
          />
        </div>
      </div>
      <WritingPanel saved={()=>!!trackerRef.current&&!trackerRef.current.hasPending()&&!trackerRef.current.hasProblem()} project={project} run={handleCompile} stopCompile={handleStopCompile} flush={flushBeforeFileChange} openPanel={()=>toggleAssistant(true)} key={id} visible={assistantOpen&&!focusMode} close={()=>toggleAssistant(false)}
        editor={editorApiRef} active={activeFile} content={content} logs={logs} loading={loading}/>
    </div>

      {workspaceMode==='split' && jumpToPdf && !compileFailed && !loading && /\.tex$/i.test(activeFile||'') &&
       <EdgeJump editor={editorApiRef} jump={jumpToPdf}/>}
      {syncNotice&&<span role="status" className="sync-badge">{syncNotice}</span>}
      <StatusBar
        cursorStore={cursorStore}
        showCursor={activeFile && getFileType(activeFile) === 'text' && !(fileLoadError && fileLoadError.path === activeFile)}
        content={content}
        showWords={Boolean(activeFile) && activeFile.toLowerCase().endsWith('.tex') && getFileType(activeFile) === 'text' && !fileLoadError}
        unsaved={unsaved||!!trackerRef.current?.hasPending()}
        saveState={trackerRef.current?.inspect(activeFile)?.state}
        lastSaved={lastSaved}
        saveProblem={saveProblem}
        saveRetrying={saveRetrying}
        compiling={compiling}
        compileFailed={compileFailed}
        compiled={compileCount > 0}
        logs={logs}
        compiler={project?.compiler==='auto'&&engine?'Auto · '+engine:project?.compiler}
        onShowLog={()=>{setShowLogs(true);if(workspaceMode==='source')setWorkspaceMode('split')}}
      />

      {showProjectSettings && (
        <ProjectSettingsModal
          projectId={id}
          project={project}
          onClose={() => setShowProjectSettings(false)}
          onSaved={(proj) => setProject(proj)}
        />
      )}
    </div>
  );
}
