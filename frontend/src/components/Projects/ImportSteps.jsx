// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.4 • 2026-12-30
/* Folia 1.3 • modified 2026-12-30 • see CHANGES */
import {Location} from './FolderPicker.jsx';
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, ChevronRight, FileArchive, Github, Info, KeyRound, Loader2, Lock, Plus, Search, Upload,
} from 'lucide-react';
import { describeSkipped } from './importNotes.js';
import api from '../../services/api.js';
import { COMPILERS } from '../../../../shared/constants.js';

const errorMessage = (err, fallback) => err?.response?.data?.message || (err?.code === 'ERR_NETWORK' ? 'Folia could not reach its backend.' : fallback);

const sizeLabel = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

const label = 'block text-sm font-bold text-ink mb-2 uppercase tracking-wider pl-1';
const input = 'w-full bg-panel border border-line rounded-2xl px-5 py-4 text-ink placeholder-muted font-medium outline-none focus:ring-4 focus:ring-accent/10 focus:border-accent transition-all';

function BackButton({ onClick, disabled }) {
  return (
    <button onClick={onClick} disabled={disabled} className="flex items-center gap-2 text-accent font-bold text-sm mb-8 hover:underline disabled:opacity-40">
      <Plus size={16} className="rotate-45" /> Back to options
    </button>
  );
}

function NameAndCompiler({ name, setName, placeholder, compiler, setCompiler }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-4">
      <div>
        <label className={label}>Project name <span className="normal-case font-medium text-muted tracking-normal">(optional)</span></label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={placeholder} className={input} />
      </div>
      <div>
        <label className="block font-bold text-ink mb-2 uppercase tracking-wider pl-1 text-[10px] sm:mt-1.5">Compiler</label>
        <select
          value={compiler}
          onChange={(e) => setCompiler(e.target.value)}
          className="w-full bg-panel border border-line rounded-xl px-4 py-2 text-sm font-bold text-ink outline-none focus:border-accent"
        >
          <option value="auto">Detect automatically</option>
          {COMPILERS.filter(c=>c!=="auto").map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
    </div>
  );
}

function SubmitBar({ onClick, disabled, busy, busyLabel, children }) {
  return (
    <div className="mt-8 pt-6 border-t border-line flex justify-end">
      <button
        onClick={onClick}
        disabled={disabled || busy}
        className="bg-accent text-accent-ink px-10 py-4 rounded-2xl font-black uppercase tracking-widest text-sm hover:bg-accent-hi active:scale-95 transition-all shadow-xl shadow-accent/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-3"
      >
        {busy ? <Loader2 size={20} className="animate-spin" /> : <ChevronRight size={20} />}
        {busy ? busyLabel : children}
      </button>
    </div>
  );
}

const ErrorNote = ({ message }) => message && (
  <p className="mt-4 flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
    <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" /> <span>{message}</span>
  </p>
);

/* ------------------------------------------------------------- upload -- */

export function UploadImportStep({ initialFolder='', onBack, onImported }) {
  const [file, setFile] = useState(null);
  const [name, setName] = useState('');
  const [compiler, setCompiler] = useState('auto');
  const [location, setLocation] = useState(initialFolder);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);
  const busy = progress !== null;

  const choose = (picked) => {
    if (!picked) return;
    if (!/\.(zip|tex)$/i.test(picked.name)) {
      setError('Choose a .zip file, or a single .tex file.');
      return;
    }
    setError(null);
    setFile(picked);
  };

  const submit = async () => {
    if (!file) return;
    const form = new FormData();
    if (name.trim()) form.append('name', name.trim());
    form.append('compiler', compiler);
    if (location) form.append('location', location);
    form.append('file', file);
    setError(null);
    setProgress(0);
    try {
      const res = await api.post('/projects/import/upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (e) => e.total && setProgress(Math.round((e.loaded / e.total) * 100)),
      });
      onImported(res.data);
    } catch (err) {
      setError(errorMessage(err, 'The project could not be imported.'));
      setProgress(null);
    }
  };

  return (
    <div className="flex flex-col flex-1">
      <BackButton onClick={onBack} disabled={busy} />
      <div className="mb-8">
        <h3 className="text-2xl font-bold text-ink mb-2">Import a project</h3>
        <p className="text-muted text-sm">
          A .zip downloaded from Overleaf (Menu → Download → Source), or any zipped folder. Folia finds the main file and compiler for you.
        </p>
      </div>

      <div className="space-y-6 flex-1">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); choose(e.dataTransfer.files?.[0]); }}
          disabled={busy}
          className={`w-full flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors ${dragging ? 'border-accent bg-accent/10' : 'border-line hover:border-accent/60 hover:bg-sel/40'}`}
        >
          {file ? (
            <>
              <FileArchive size={32} className="text-accent" />
              <span className="font-semibold text-ink break-all">{file.name}</span>
              <span className="text-xs text-muted">{sizeLabel(file.size)} · click to choose another file</span>
            </>
          ) : (
            <>
              <Upload size={32} className="text-muted" />
              <span className="font-semibold text-ink">Drop a .zip here, or click to choose</span>
              <span className="text-xs text-muted">.zip or .tex</span>
            </>
          )}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".zip,.tex,application/zip"
          className="hidden"
          onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ''; }}
        />

        <NameAndCompiler
          name={name}
          setName={setName}
          placeholder={file ? file.name.replace(/\.(zip|tex)$/i, '').replace(/[-_]+/g, ' ') : 'Taken from the file name'}
          compiler={compiler}
          setCompiler={setCompiler}
        />


        <Location value={location} onChange={setLocation}/>
        {busy && (
          <div>
            <div className="h-1.5 rounded-full bg-sel overflow-hidden">
              <div className="h-full bg-accent transition-all" style={{ width: `${progress}%` }} />
            </div>
            <p className="mt-2 text-xs text-muted">{progress < 100 ? `Uploading… ${progress}%` : 'Checking files and saving the first version…'}</p>
          </div>
        )}
        <ErrorNote message={error} />
      </div>

      <SubmitBar onClick={submit} disabled={!file} busy={busy} busyLabel="Importing…">Import project</SubmitBar>
    </div>
  );
}

/* -------------------------------------------------------------- result -- */

export function ImportResult({ result, onOpen }) {
  const { data: project, imported, skipped = [], otherFiles = 0, mainFile, compiler } = result;
  const notes = describeSkipped(skipped);
  return (
    <div className="flex flex-col flex-1">
      <div className="mb-6 flex items-start gap-4">
        <CheckCircle2 size={32} className="text-good flex-shrink-0" />
        <div>
          <h3 className="text-2xl font-bold text-ink mb-1">{project.name} is ready</h3>
          <p className="text-muted text-sm">
            {imported} file{imported === 1 ? '' : 's'} imported. Main file <span className="font-mono text-ink">{mainFile}</span>, compiled with {compiler}.
            {otherFiles > 0 && ` ${otherFiles} other file${otherFiles === 1 ? ' was' : 's were'} not needed (scripts, licences, settings).`}
          </p>
        </div>
      </div>

      {/* Same quiet style as the notes in the GitHub push window. */}
      <div className="flex flex-1 items-start gap-2.5 rounded-xl border border-line bg-well/60 px-4 py-3 text-[13px] leading-5 text-muted [&_b]:font-semibold [&_b]:text-ink" role="status">
        <Info size={15} className="mt-0.5 flex-shrink-0 text-muted" />
        <div className="min-w-0 flex-1">
          <b>{notes.title}</b>
          {notes.notes.map((note) => <p key={note} className="mt-1">{note}</p>)}
          <ul className="mt-2 max-h-56 space-y-0.5 overflow-auto border-t border-line pt-2 text-xs">
            {notes.items.map((item) => (
              <li key={item.path} className="flex justify-between gap-3">
                <span className="truncate font-mono text-ink" title={item.path}>{item.path}</span>
                <span className="flex-shrink-0 text-muted">{item.text}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <SubmitBar onClick={onOpen}>Open project</SubmitBar>
    </div>
  );
}
