// Modified by the Folia project, 2026-12-31. See CHANGES.
import FoliaGlyph from '../Common/FoliaGlyph.jsx';
// Folia 1.4 • 2026-12-30
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import {useSettingsStore} from '../../store/settingsStore.js';
import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import api from '../../services/api.js';
import { useDialog } from '../Common/DialogProvider.jsx';
import { useEscapeToClose } from '../Common/useEscapeToClose.js';

const COMPILERS = ['auto','pdflatex', 'xelatex', 'lualatex'];

/**
 * Per-project settings (Overleaf's Settings → Compiler section):
 * main document dropdown (all .tex files) + compiler engine.
 */
export default function ProjectSettingsModal({ projectId, project, onClose, onSaved }) {
  const dialog = useDialog();
  const [tab,setTab]=useState('Editor');
  const st=useSettingsStore();
  const [prefs,updatePrefs]=useState(()=>({...st}));
  const change=(key,val)=>updatePrefs(p=>({...p,[key]:val}));
  const toggle=(key,label)=><label>{label}<input type="checkbox" checked={!!prefs[key]} onChange={e=>change(key,e.target.checked)}/></label>;
  const [texFiles, setTexFiles] = useState([]);
  // Empty when the project has no main document (it was deleted).
  const [mainFile, setMainFile] = useState(project?.main_file || '');
  const [compiler, setCompiler] = useState(project?.compiler || 'pdflatex');
  const [name, setName] = useState(project?.name || '');
  const [saving, setSaving] = useState(false);
  const modalRef = useRef(null);
  useEscapeToClose(modalRef, onClose);

  useEffect(() => {
    // Flatten the tree to list every .tex file as a main-document candidate
    api.get(`/projects/${projectId}/files`).then((res) => {
      const out = [];
      const walk = (nodes) => {
        for (const n of nodes) {
          if (n.type === 'folder') walk(n.children || []);
          else if (/\.tex$/i.test(n.name)) out.push(n.path);
        }
      };
      walk(res.data.data || []);
      setTexFiles(out);
    }).catch(() => {});
  }, [projectId]);

  const save = async () => {
    setSaving(true);
    try {
      const res = await api.put(`/projects/${projectId}`, {
        name: name.trim() || undefined,
        // Sent only when changed: an unchanged main document that no longer
        // exists must not stop the name or compiler from being saved.
        main_file: mainFile && mainFile !== project?.main_file ? mainFile : undefined,
        compiler,
      });
      for(const key of ["wordWrap","fontSize","theme","family","visual","autoCompile","spell","suggest"])st.setPref(key,prefs[key]);
      onSaved?.(res.data.data);
      onClose();
    } catch (err) {
      await dialog.alert({
        title: 'Settings not saved',
        message: err.response?.data?.message || 'Folia could not save these project settings.',
        tone: 'danger',
      });
    } finally {
      setSaving(false);
    }
  };

  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/30 p-4" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
    <div role="dialog" aria-label="Settings" aria-modal="true" ref={modalRef} className="w-[900px] max-w-full overflow-hidden rounded-xl shadow-2xl bg-panel">
      <div className="flex px-6 py-4 text-xl justify-between items-center border-b border-line"><b>Settings</b><button title="Close" onClick={onClose}><X size={18}/></button></div>
      <div className="ol-settings">
        <nav>{['Editor','Compiler','Appearance'].map((v,i)=><button key={v} onClick={()=>setTab(v)} aria-pressed={v===tab}><FoliaGlyph name={['edit','settings','palette'][i]}/>{v}</button>)}</nav>
        <section className="ide-settings-tab-content"><h3>{tab}</h3>
          {tab==='Editor'&&<>
            {toggle('suggest','Auto-complete')}{toggle('wordWrap','Line wrapping')}{toggle('spell','Offline English spelling')}{toggle('visual','Visual editing for headings and emphasis')}
            <p className="text-xs text-muted mt-4">Spelling uses the local macOS word list. Specialized terms may be flagged. Visual mode reveals LaTeX on the active line. Formulas, environments and complex commands stay in source form.</p>
          </>}
          {tab==='Compiler'&&<>
            <label>Project name<input value={name} onChange={e=>setName(e.target.value)}/></label>
            <label>Compiler<select value={compiler} onChange={e=>setCompiler(e.target.value)}>{COMPILERS.map((v,i)=><option value={v} key={v}>{['Auto · detect dependencies','pdfLaTeX','XeLaTeX','LuaLaTeX'][i]}</option>)}</select></label>
            <label>Main document<select value={mainFile} onChange={e=>setMainFile(e.target.value)}>{!mainFile&&<option value="">Choose a document</option>}{texFiles.map(v=><option key={v}>{v}</option>)}</select></label>
            {toggle('autoCompile','Auto compile after save')}
            <p className="text-muted text-xs mt-4">Uses your local TeX distribution. Missing packages are never installed automatically.</p>
          </>}
          {tab==='Appearance'&&<>
            <label>Overall theme<select value={prefs.theme} onChange={e=>change('theme',e.target.value)}><option value="light">Light</option><option value="dark">Dark</option></select></label>
            <label>Editor font<select value={prefs.family} onChange={e=>change('family',e.target.value)}>{['Menlo','Monaco','Courier New'].map(v=><option key={v}>{v}</option>)}</select></label>
            <label>Font size<select value={prefs.fontSize} onChange={e=>change('fontSize',Number(e.target.value))}>{Array.from({length:15},(_,n)=><option key={n} value={n+10}>{n+10}px</option>)}</select></label>
          </>}
        </section>
      </div>
      <div className="flex justify-end items-center gap-5 border-t border-line px-6 py-3 text-sm"><button onClick={onClose}>Cancel</button><button className="ol-action" disabled={saving} onClick={save}>Save</button></div>
    </div></div>;
}
