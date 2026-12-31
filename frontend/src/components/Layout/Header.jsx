// Modified by the Folia project, 2026-12-31. See CHANGES.
import {FolderOpen as ProjectFolderMenuIcon} from 'lucide-react';
import FoliaGlyph from '../Common/FoliaGlyph.jsx';
// Folia 1.4 • 2026-12-30
/* Folia 1.3 • modified 2026-12-30 • see CHANGES */
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  BookOpen, Bug, ChartBar, Check, ChevronDown, Code2, Copy, FileArchive, Lightbulb,
  FilePlus, FileSearch, FileType, FolderPlus, Github, HelpCircle, Home, Menu,
  Moon, Play, RefreshCw, Settings, Sun, Upload, WrapText, Wrench, ZoomIn, ZoomOut,
} from 'lucide-react';
import useTheme from '../../hooks/useTheme.js';
import { useSettingsStore } from '../../store/settingsStore.js';
import { useDialog } from '../Common/DialogProvider.jsx';
import api from '../../services/api.js';
import { downloadFile } from '../../services/desktop.js';

const dispatchEditorEvent = (name, detail) => {
  window.dispatchEvent(new CustomEvent(name, { detail }));
};

function HeaderMenu({ label, items, open, onToggle, onClose }) {
  return (
    <div className="relative">
      <button
        data-insert-menu={label==='Insert'?'yes':undefined} onClick={onToggle}
        className={`flex items-center gap-1 rounded px-3 py-1.5 text-sm font-semibold transition-colors ${open ? 'bg-sel text-ink' : 'text-muted hover:bg-sel hover:text-ink'}`}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {label}
        <ChevronDown size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div role="menu" className="absolute left-0 top-10 z-[100] w-72 overflow-hidden rounded-xl border border-line bg-panel py-1.5 shadow-2xl">
          {items.map((item, index) => item.divider ? (
            <div key={`divider-${index}`} className="mx-2 my-1 h-px bg-line" />
          ) : (
            <button
              key={item.label}
              role="menuitem"
              onClick={() => {
                onClose();
                item.onClick();
              }}
              className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm font-medium text-muted transition-colors hover:bg-sel hover:text-ink"
            >
              <span className="flex w-4 flex-shrink-0 justify-center text-muted">{item.icon}</span>
              <span className="min-w-0 flex-1">{item.label}</span>
              {item.checked && <Check size={14} className="text-accent" />}
              {item.shortcut && <span className="text-[10px] font-semibold text-muted/70">{item.shortcut}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Header() {
  const { id } = useParams();
  const navigate = useNavigate();
  const dialog = useDialog();
  const [projectName,setProjectName] = useState("");
  useEffect(() => { const update = e => setProjectName(e.detail); window.addEventListener("ol:title", update); return () => window.removeEventListener("ol:title",update); }, []);
  const { isDark, toggleTheme } = useTheme();
  const { fontSize, setFontSize, wordWrap, setWordWrap } = useSettingsStore();
  const [openMenu, setOpenMenu] = useState(null);
  const menusRef = useRef(null);

  useEffect(() => {
    const closeOutside = (event) => {
      if (!event.target.closest('.ol-top')) setOpenMenu(null);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', closeOutside);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOutside);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  // Text typed just now is written first, so a copy or a download of the
  // project holds it (the editor sets this while a project is open).
  const saveFirst = async () => {
    try { await window.texowlBeforeUpdate?.(); } catch { /* the copy is made from what is on disk */ }
  };

  const duplicateProject = async () => {
    try {
      await saveFirst();
      const response = await api.post(`/projects/${id}/duplicate`);
      if(response.data?.data?.id && parent!==window)parent.postMessage({folio:'go',path:'/app/editor/'+response.data.data.id},location.origin);
      else if (response.data?.data?.id) navigate(`/app/editor/${response.data.data.id}`);
    } catch (error) {
      await dialog.alert({
        title: 'Project not duplicated',
        message: error.response?.data?.message || 'Folia could not make a copy of this project.',
        tone: 'danger',
      });
    }
  };

  const action = (label, detail, shortcut) => ({label,shortcut,onClick:()=>dispatchEditorEvent('ol:cmd',detail)});
  const menus = useMemo(() => ({
    File: [
      {label:'Save',shortcut:'⌘S',onClick:()=>window.dispatchEvent(new Event('folia:save'))},
      { label: 'New file', icon: <FilePlus size={14} />, onClick: () => dispatchEditorEvent('texowl:new-file') },
      { label: 'New folder', icon: <FolderPlus size={14} />, onClick: () => dispatchEditorEvent('texowl:new-folder') },
      { label: 'Add files or folder', icon: <Upload size={14} />, onClick: () => dispatchEditorEvent('texowl:upload-file') },
      { divider: true },
      { label: 'Download project source', icon: <FileArchive size={14} />, onClick: async () => { await saveFirst(); downloadFile(`${api.defaults.baseURL}/projects/${id}/zip`); } },
      { label: 'Download compiled PDF', icon: <FileType size={14} />, onClick: () => downloadFile(`${api.defaults.baseURL}/projects/${id}/pdf?download=1`) },
    ],
    Edit: [action('Undo','undo','⌘Z'),action('Redo','redo','⌘⇧Z'),action('Find and replace','search','⌘F'),action('Search project','searchAll','⌘⇧F'),action('Go to line…','line','Ctrl G'),action('Select all','selectAll','⌘A')],
    Insert: [action('Section','section'),action('Equation…','math'),action('Symbols…','symbols'),action('Citation','citation'),action('Image…','figure'),action('Table…','table'),action('List…','list'),action('Link','link')],
    View: [
      action('Editor and PDF','split'),action('Editor only','source'),action('PDF only','pdf'),action('Focus mode','focus','⌘⇧M'),action('Errors and warnings','logs'),action('Version history','history'),
      {label:'Project folders',shortcut:'⌘⇧P',icon:<ProjectFolderMenuIcon size={14}/>,onClick:()=>window.parent.postMessage({folio:'key',key:'picker'},location.origin)},
      { label: 'Toggle file panel', icon: <Menu size={14} />, onClick: () => dispatchEditorEvent('texowl:toggle-sidebar') },
      { label: 'Find in active file', icon: <FileSearch size={14} />, shortcut: '⌘F', onClick: () => dispatchEditorEvent('texowl:search-editor') },
      { label: 'Word wrap', icon: <WrapText size={14} />, checked: wordWrap, onClick: () => setWordWrap(!wordWrap) },
      { divider: true },
      { label: 'Increase editor text', icon: <ZoomIn size={14} />, onClick: () => setFontSize(Math.min(24, fontSize + 1)) },
      { label: 'Decrease editor text', icon: <ZoomOut size={14} />, onClick: () => setFontSize(Math.max(10, fontSize - 1)) },
      { label: isDark ? 'Use Porcelain appearance' : 'Use Midnight Harbor appearance', icon: isDark ? <Sun size={14} /> : <Moon size={14} />, onClick: toggleTheme },
    ],
    Format: [action('Bold','bold'),action('Italic','italic'),action('Fold all','fold'),action('Unfold all','unfold')],
    Project: [
      {label:'Download source ZIP',onClick:async()=>{await saveFirst(); downloadFile('/api/projects/'+id+'/zip')}},
      {label:'Rename project…',onClick:()=>dispatchEditorEvent('ol:cmd','rename')},
      action('History','history'),
      { label: 'Compile document', icon: <Play size={14} />, shortcut: '⌘Enter', onClick: () => dispatchEditorEvent('texowl:compile') },
      { label: 'Recompile from scratch', icon: <RefreshCw size={14} />, onClick: () => dispatchEditorEvent('texowl:compile', { clean: true }) },
      { label: 'Project settings', icon: <Settings size={14} />, onClick: () => dispatchEditorEvent('texowl:project-settings') },
      { divider: true },
      { label: 'Word count', icon: <ChartBar size={14} />, onClick: () => dispatchEditorEvent('texowl:request-word-count') },
      { label: 'Make a project copy', icon: <Copy size={14} />, onClick: duplicateProject },
      { divider: true },
    ],
    Help: [
      {
        label: 'Keyboard shortcuts', icon: <Code2 size={14} />, onClick: () => dialog.alert({
          title: 'Keyboard shortcuts',
          message: '⌘W  Close tab · Ctrl+Tab  Next tab · Ctrl+Shift+Tab  Previous tab\n⌘S  Save active file\n⌘Enter  Compile document\n⌘F  Find in active file\nCtrl+Alt+J  Jump from source to PDF\nRight-click  Context actions',
        }),
      },
      {
        label: 'Supported file types', icon: <BookOpen size={14} />, onClick: () => dialog.alert({
          title: 'Supported project files',
          message: 'Editable text: .tex, .bib, .txt, .md, .sty, .cls\nLaTeX companions: .bst, .bbl, .def, .cfg, .bbx, .cbx, .lbx, .dtx, .ins, .ltx, .fd, .clo, .ldf, .ist\nData and figure code: .csv, .dat, .tsv, .tikz, .pgf, .pdf_tex, .lua, .xmpdata\nDocuments, images and fonts: .pdf, .png, .jpg, .jpeg, .webp, .eps, .otf, .ttf\n\nGenerated .aux, .log, and similar build files are skipped. Active web formats such as HTML, XML, and SVG are not accepted.',
        }),
      },
      { divider: true },
      // Version, licence and the AGPL notices live on the About page.
      { label: 'About Folia', icon: <HelpCircle size={14} />, onClick: () => navigate('/app/about') },
    ],
  }), [dialog, duplicateProject, fontSize, id, isDark, navigate, setFontSize, setWordWrap, toggleTheme, wordWrap]);

  return (
    <header className="ol-top relative z-50 flex h-10 flex-shrink-0 items-center justify-between border-b border-line bg-chrome px-4">
      <div className="flex items-center gap-4">
        <Link to="/app/dashboard" className="group flex items-center text-ink transition-opacity hover:opacity-80" aria-label="Folia dashboard">
          <img src="/folia.svg" alt="" width="32" height="32"/>
        </Link>

        {id && (
          <nav ref={menusRef} aria-label="Editor menus" className="flex h-full items-center">
            {Object.entries(menus).filter(([k])=>k!=="Project").map(([label, items]) => (
              <HeaderMenu
                key={label}
                label={label}
                items={items}
                open={openMenu === label}
                onToggle={() => setOpenMenu((current) => current === label ? null : label)}
                onClose={() => setOpenMenu(null)}
              />
            ))}
          </nav>
        )}
      </div>

      <div className="ol-name">
        <HeaderMenu label={projectName||'Project'} items={menus.Project} open={openMenu==='Project'} onToggle={()=>setOpenMenu(openMenu==='Project'?null:'Project')} onClose={()=>setOpenMenu(null)}/>
      </div>
      <div className="flex items-center gap-2">
        <button title="History" onClick={()=>dispatchEditorEvent('ol:cmd','history')}><FoliaGlyph name="history"/></button>
        <button title="Project settings" onClick={()=>dispatchEditorEvent('texowl:project-settings')}><FoliaGlyph name="settings"/></button>
        <button title="Switch theme" onClick={toggleTheme}>{isDark?<Sun size={16}/>:<Moon size={16}/>}</button>
        <div className="ol-layout"><HeaderMenu label="Layout" items={menus.View.slice(0,4)} open={openMenu==='Layout'} onToggle={()=>setOpenMenu(openMenu==='Layout'?null:'Layout')} onClose={()=>setOpenMenu(null)}/></div>
      </div>
    </header>
  );
}
