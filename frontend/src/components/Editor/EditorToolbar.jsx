// Modified by the Folia project, 2026-12-31. See CHANGES.
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import React from 'react';
import {
  Bold, BookOpen, Crosshair, Heading, ImagePlus, Italic, Link,
  Check, ChevronDown, Columns2, ExternalLink, FileCode2, FileType2,
  ImageOff, List, Maximize2, Play, Redo2, RefreshCw, Save, Search, Settings, Sigma, Square, Table2, Undo2, X,
} from 'lucide-react';
import { useSettingsStore } from '../../store/settingsStore.js';

const editorActions = [
  { command: 'undo', label: 'Undo', icon: Undo2 },
  { command: 'redo', label: 'Redo', icon: Redo2 },
  { command: 'section', label: 'Insert section', icon: Heading },
  { command: 'bold', label: 'Bold', icon: Bold },
  { command: 'italic', label: 'Italic', icon: Italic },
  { command: 'math', label: 'Equation', icon: Sigma },
  { command: 'link', label: 'Insert link', icon: Link },
  { command: 'citation', label: 'Insert citation', icon: BookOpen },
  { command: 'figure', label: 'Insert figure', icon: ImagePlus },
  { command: 'table', label: 'Insert table', icon: Table2 },
  { command: 'list', label: 'Insert list', icon: List },

];

const layoutOptions = [
  { value: 'split', label: 'Split workspace', icon: Columns2 },
  { value: 'source', label: 'Source only', icon: FileCode2 },
  { value: 'pdf', label: 'PDF only', icon: FileType2 },
];

export default function EditorToolbar({
  onCompile, onStopCompile, onCompileDraft, onCompileScope, onCompileClean, onSave, onJumpToPdf, onEditorCommand,
  seconds,changeLimit,part, lastSaved, saveProblem = null, saveRetrying = true, compileFailed = false, compiling, previewIsDraft = false, previewScope = null,
  currentCompileScope = null, compileScopeCount = 0, compileScopeReason = null,
  workspaceMode = 'split', onWorkspaceModeChange,
  focusMode = false, onFocusModeChange, onOpenPdf,
}) {
  const [showSettings, setShowSettings] = React.useState(false);
  const [showLayout, setShowLayout] = React.useState(false);
  const [showCompileMenu, setShowCompileMenu] = React.useState(false);
  const layoutRef = React.useRef(null);
  const compileRef = React.useRef(null);
  const { theme, setTheme, fontSize, setFontSize, wordWrap, setWordWrap, autoCompile, setAutoCompile } = useSettingsStore();

  React.useEffect(() => {
    const closeOutside = (event) => {
      if (layoutRef.current && !layoutRef.current.contains(event.target)) setShowLayout(false);
      if (compileRef.current && !compileRef.current.contains(event.target)) setShowCompileMenu(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setShowLayout(false);
        setShowCompileMenu(false);
      }
    };
    document.addEventListener('mousedown', closeOutside);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOutside);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  const {visual,setPref}=useSettingsStore();
  if (part==='pdf') return (
        <div className="relative" ref={compileRef}>
          <div className="flex overflow-hidden rounded-full">
            {compiling && onStopCompile ? (
              <button
                onClick={onStopCompile}
                title="Stop this compile"
                className="flex items-center gap-1.5 bg-accent px-3 py-0 text-sm font-semibold text-accent-ink transition hover:bg-accent-hi"
              >
                <Square size={12} fill="currentColor" /> Stop
              </button>
            ) : (
              <button
                onClick={onCompile}
                disabled={compiling}
                className="flex items-center gap-1.5 bg-accent px-3 py-0 text-sm font-semibold text-accent-ink transition hover:bg-accent-hi disabled:cursor-wait disabled:opacity-60"
              >
                <Play size={12} fill="currentColor" /> {compiling ? 'Compiling' : 'Recompile'}
              </button>
            )}
            <button
              onClick={() => setShowCompileMenu((current) => !current)}
              disabled={compiling}
              aria-label="Compile options"
              aria-haspopup="menu"
              aria-expanded={showCompileMenu}
              className="border-l border-accent-ink/20 bg-accent px-2 text-accent-ink transition hover:bg-accent-hi disabled:cursor-wait disabled:opacity-60"
              title="Compile options"
            >
              <ChevronDown size={13} />
            </button>
          </div>

          {showCompileMenu && (
            <div role="menu" className="absolute left-0 top-8 z-[70] w-72 max-h-[70vh] overflow-auto rounded-xl border border-line bg-panel py-1.5 shadow-2xl">
              <label className="flex items-center justify-between text-sm px-3 py-2">Time limit
                <select aria-label="Compile time limit" className="bg-panel text-ink border border-line rounded px-2 py-1" value={seconds} onChange={e=>changeLimit(Number(e.target.value))}>
                 {[120,300,600,1200,1800].map(n=><option value={n} key={n}>{n/60} min{n===120?' (default)':''}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm px-3 py-2"><input type="checkbox" checked={autoCompile} onChange={e=>setAutoCompile(e.target.checked)}/>Auto compile</label>
              <div className="px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-muted">Document scope</div>
              <button
                role="menuitem"
                onClick={() => { setShowCompileMenu(false); onCompile?.(); }}
                className="flex w-full items-start gap-3 px-4 py-2.5 text-left text-muted transition-colors hover:bg-sel hover:text-ink"
              >
                <FileCode2 size={16} className="mt-0.5 flex-shrink-0" />
                <span>
                  <span className="block text-sm font-semibold">Full document</span>
                  <span className="mt-0.5 block text-[11px] leading-4 text-muted/80">Accurate PDF with every document part.</span>
                </span>
              </button>
              {currentCompileScope ? (
                <button
                  role="menuitem"
                  onClick={() => { setShowCompileMenu(false); onCompileScope?.(currentCompileScope); }}
                  className="flex w-full items-start gap-3 px-4 py-2.5 text-left text-muted transition-colors hover:bg-sel hover:text-ink"
                >
                  <BookOpen size={16} className="mt-0.5 flex-shrink-0" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">Current part · {currentCompileScope.label}</span>
                    <span className="mt-0.5 block truncate text-[11px] leading-4 text-muted/80">
                      {currentCompileScope.kind === 'input' ? 'Input-based part' : 'Include-based part'} {'\u00b7'} {currentCompileScope.path}
                    </span>
                  </span>
                </button>
              ) : (
                <div className="mx-3 my-1 rounded-lg border border-line bg-well/50 px-3 py-2 text-[11px] leading-4 text-muted">
                  {compileScopeCount > 0
                    ? `Open a file inside one of the ${compileScopeCount} detected document parts to compile only that part.`
                    : (compileScopeReason || 'Add major parts with \\include{...} or body-level \\input{...} files to enable partial compilation.')}
                </div>
              )}
              <div className="mx-2 my-1 h-px bg-line" />
              <div className="px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-muted">Fast previews</div>
              <button
                role="menuitem"
                onClick={() => { setShowCompileMenu(false); onCompileDraft?.(); }}
                className="flex w-full items-start gap-3 px-4 py-2.5 text-left text-muted transition-colors hover:bg-sel hover:text-ink"
              >
                <ImageOff size={16} className="mt-0.5 flex-shrink-0" />
                <span>
                  <span className="block text-sm font-semibold">Draft compile</span>
                  <span className="mt-0.5 block text-[11px] leading-4 text-muted/80">Use image placeholders for a faster preview.</span>
                </span>
              </button>
              {currentCompileScope && (
                <button
                  role="menuitem"
                  onClick={() => { setShowCompileMenu(false); onCompileScope?.(currentCompileScope, { draft: true }); }}
                  className="flex w-full items-start gap-3 px-4 py-2.5 text-left text-muted transition-colors hover:bg-sel hover:text-ink"
                >
                  <ImageOff size={16} className="mt-0.5 flex-shrink-0" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">Current part · Draft graphics</span>
                    <span className="mt-0.5 block text-[11px] leading-4 text-muted/80">Lowest-memory preview for {currentCompileScope.label}.</span>
                  </span>
                </button>
              )}
              {onCompileClean && (
                <button
                  role="menuitem"
                  onClick={() => { setShowCompileMenu(false); onCompileClean(); }}
                  className="flex w-full items-start gap-3 px-4 py-2.5 text-left text-muted transition-colors hover:bg-sel hover:text-ink"
                >
                  <RefreshCw size={16} className="mt-0.5 flex-shrink-0" />
                  <span>
                    <span className="block text-sm font-semibold">Recompile from scratch</span>
                    <span className="mt-0.5 block text-[11px] leading-4 text-muted/80">Clear cached build files and compile normally.</span>
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
  );
  return <div className="ol-bar ol-editorbar">
    <div className="ol-mode">{['Code Editor','Visual'].map((label,i)=><button key={label} title={i?'Visual editing for headings and emphasis. Select a line for LaTeX.':'Edit LaTeX source'} aria-pressed={visual===!!i} onClick={()=>setPref('visual',!!i)}>{label}</button>)}</div>
    <div className="flex flex-1 min-w-0 items-center overflow-x-auto no-scrollbar" aria-label="Editor tools">
      {editorActions.map(({command,label,icon:Icon})=><button key={command} title={label} data-insert-tool={['math','table','list','figure'].includes(command)?command:undefined} aria-label={label} onMouseDown={e=>e.preventDefault()} onClick={e=>onEditorCommand(command,e.currentTarget)}><Icon size={16}/></button>)}
      <button title="Symbols" data-insert-tool="symbols" onMouseDown={e=>e.preventDefault()} onClick={e=>onEditorCommand('symbols',e.currentTarget)}>Ω</button>
    </div>
    {workspaceMode==='source' ? <button className="ol-action" onClick={onCompile}>Recompile</button>:<button title="Jump to this line in the PDF (Ctrl+Alt+J)" onClick={onJumpToPdf} disabled={!onJumpToPdf}><Crosshair size={16}/></button>}
    <button title="Find and replace" onClick={()=>onEditorCommand('search')}><Search size={16}/></button>
  </div>
}
