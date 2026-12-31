// Modified by the Folia project, 2026-12-31. See CHANGES.
import {managedAI,isAIPath} from '../config/aiFolder.js';
import {reserved} from '../security/libraryPolicy.js';
// Folia 1.4 • 2026-12-30
/* Folia 1.3 • modified 2026-12-30 • see CHANGES */
/* Folia local edition • modified 2026-12-30 • see CHANGES */
/**
 * Create projects from outside sources: a .zip (Overleaf download, GitHub
 * archive, any zipped folder) or a single .tex file.
 *
 * Every file goes through the same checks as an upload (path, type,
 * contents, project limits). Files Folia does not accept are skipped and
 * reported, never written.
 */
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { Readable, Transform } from 'stream';
import { pipeline } from 'stream/promises';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { v4 as uuidv4 } from 'uuid';
import db from '../db/database.js';
import { dataDir, projectPath, resolveInProject, registerProjectLocation } from '../config/paths.js';
import { createProjectFolder, discardProjectFolder } from './projectLocation.js';
import {
  ALLOWED_EXTENSIONS, BINARY_EXTENSIONS, FILE_LIMITS, formatLimit, isIgnoredBuildArtifact,
  validateFileBuffer, validateFileOnDisk, validateRelativePath,
} from '../security/filePolicy.js';
import { getFileType } from '../utils/fileHelpers.js';
import { ensureProjectHistory, removeProjectHistory } from './historyService.js';

import { COMPILERS } from '../../../shared/constants.js';

const execFileAsync = promisify(execFile);
const GIT = process.env.GIT_EXECUTABLE || 'git';
const importTempDir = path.join(dataDir, 'import-temp');
const MAX_ARCHIVE_ENTRIES = FILE_LIMITS.maxArchiveEntries;
// A figure bigger than this is never held in memory: it is unpacked to a
// temporary file, checked by its first bytes, and copied into the project.
const IN_MEMORY_BYTES = 16 * 1024 * 1024;
// Smaller files are held in memory until the project is made, up to this
// much in all; the files after that are unpacked to temporary files too, so
// an archive of many small files cannot fill the memory.
// TEXOWL_IMPORT_MEMORY_BYTES changes it (read on each import).
const importMemoryBudget = () => {
  const value = Number.parseInt(process.env.TEXOWL_IMPORT_MEMORY_BYTES || '', 10);
  return Number.isFinite(value) && value > 0 ? value : 256 * 1024 * 1024;
};

// Types a document may \input or \includegraphics that Folia does not keep:
// worth telling the user about. Anything else (scripts, licences, CI files)
// is counted, not listed.
const NOTABLE_EXTENSIONS = new Set([
  '.ps', '.svg', '.gif', '.bmp', '.tif', '.tiff', '.asy', '.mp', '.glo', '.gls', '.nlo',
]);

const fail = (status, message, extra = {}) => Object.assign(new Error(message), { status, ...extra });

// Noise that zips and repositories carry; skipped without a report line.
const QUIET_SKIP = /(^|\/)(FoliaSource|Trash|__MACOSX|\.git|\.github|\.vscode|\.idea|node_modules)(\/|$)|(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini|\.gitignore|\.gitattributes|\.latexmkrc)$|(^|\/)\._/i;

/* ------------------------------------------------------------------ zip -- */

/**
 * List the files in a zip without extracting anything. Each entry's data is
 * inflated on demand, capped at its declared size (zip bombs stop there).
 */
// Code page 437, upper half: what the zip format says an unmarked name is
// written in. Western European code page 850 has the accented letters of
// names (ä ö ü ß é è à ç ñ Ü ...) at the same places.
const CP437_UPPER = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐'
  + '└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0';

// Names of entries that are not marked as UTF-8. Many tools (the macOS
// Finder among them) write UTF-8 without the mark, so that is tried first.
// Bytes that are not valid UTF-8 are a legacy code page, and the zip does
// not say which: Latin-1 (older Unix tools) or the zip format's own page
// 437 (older Windows tools). The bytes 0x80-0x9F tell them apart: page 437
// has its most common accented letters there (é ä ö ü Ü à è ç), Latin-1 only
// invisible control characters, which no name is meant to hold.
export function legacyEntryName(rawName) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(rawName);
  } catch {
    if (!rawName.some((byte) => byte >= 0x80 && byte <= 0x9f)) return rawName.toString('latin1');
    return Array.from(rawName, (byte) => (byte < 0x80 ? String.fromCharCode(byte) : CP437_UPPER[byte - 0x80])).join('');
  }
}

// Reads a zip held in memory (a Buffer) or kept on disk ({ filePath }): a large
// archive is read in pieces, never loaded whole.
function zipReader(source) {
  if (Buffer.isBuffer(source)) {
    return {
      size: source.length,
      readAt: (position, length) => source.subarray(position, position + length),
      stream: (start, end) => Readable.from([source.subarray(start, end)], { objectMode: false }),
    };
  }
  const filePath = source?.filePath;
  let size;
  try { size = fs.statSync(filePath).size; } catch { throw fail(400, 'This is not a valid .zip file.'); }
  return {
    size,
    readAt: (position, length) => {
      const out = Buffer.alloc(length);
      const fd = fs.openSync(filePath, 'r');
      try {
        let got = 0;
        while (got < length) {
          const n = fs.readSync(fd, out, got, length - got, position + got);
          if (n === 0) break;
          got += n;
        }
        return out.subarray(0, got);
      } finally { fs.closeSync(fd); }
    },
    stream: (start, end) => (end > start ? fs.createReadStream(filePath, { start, end: end - 1 }) : Readable.from([])),
  };
}

export function readZipEntries(source) {
  const reader = zipReader(source);
  if (reader.size < 22) throw fail(400, 'This is not a valid .zip file.');

  // End of central directory: last 22 bytes + up to 64 KB of comment
  const tailLength = Math.min(reader.size, 22 + 0xffff);
  const tail = reader.readAt(reader.size - tailLength, tailLength);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i -= 1) {
    if (tail.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw fail(400, 'This is not a valid .zip file.');

  const count = tail.readUInt16LE(eocd + 10);
  const directorySize = tail.readUInt32LE(eocd + 12);
  const cdOffset = tail.readUInt32LE(eocd + 16);
  if (count === 0xffff || cdOffset === 0xffffffff) {
    throw fail(400, 'This zip uses the ZIP64 format, which Folia cannot read. Zip the folder again with your system\'s "Compress" command.');
  }
  if (count > MAX_ARCHIVE_ENTRIES) throw fail(413, `The zip has more than ${MAX_ARCHIVE_ENTRIES} entries.`);
  if (cdOffset + directorySize > reader.size) throw fail(400, 'The zip file is damaged.');
  // The list of entries; names and sizes only, small even for a huge archive.
  const buffer = reader.readAt(cdOffset, directorySize);

  const entries = [];
  let p = 0;
  for (let n = 0; n < count; n += 1) {
    if (p + 46 > buffer.length || buffer.readUInt32LE(p) !== 0x02014b50) throw fail(400, 'The zip file is damaged.');
    const flags = buffer.readUInt16LE(p + 8);
    const method = buffer.readUInt16LE(p + 10);
    const compressedSize = buffer.readUInt32LE(p + 20);
    const size = buffer.readUInt32LE(p + 24);
    const nameLength = buffer.readUInt16LE(p + 28);
    const extraLength = buffer.readUInt16LE(p + 30);
    const commentLength = buffer.readUInt16LE(p + 32);
    const unixMode = buffer.readUInt32LE(p + 38) >>> 16;
    const localOffset = buffer.readUInt32LE(p + 42);
    const rawName = buffer.subarray(p + 46, p + 46 + nameLength);
    const name = (flags & 0x800 ? rawName.toString('utf8') : legacyEntryName(rawName)).replace(/\\/g, '/');
    p += 46 + nameLength + extraLength + commentLength;

    if (name.endsWith('/')) continue; // directory
    const entry = { path: name, size };
    if ((unixMode & 0o170000) === 0o120000) entry.problem = 'links are not allowed';
    else if (flags & 0x1) entry.problem = 'password-protected';
    else if (method !== 0 && method !== 8) entry.problem = 'unsupported compression';
    // Where this entry's data starts in the zip (checked against the file).
    const dataStart = () => {
      const local = reader.readAt(localOffset, 30);
      if (local.length < 30 || local.readUInt32LE(0) !== 0x04034b50) throw fail(400, `The zip file is damaged (${name}).`);
      const start = localOffset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
      if (start + compressedSize > reader.size) throw fail(400, `The zip file is damaged (${name}).`);
      return start;
    };
    // Checked before anything is read, so the compressed size of a crafted
    // entry (say 10 bytes declared, 300 MB compressed) is never allocated.
    // Stored data is the file itself; deflate adds at most a few bytes per
    // block, so its output can never be much smaller than its input.
    const sizesPossible = () => {
      const possible = method === 0
        ? compressedSize === size
        : compressedSize <= size + Math.ceil(size / 1000) + 1024;
      if (!possible) throw fail(400, `The zip file is damaged (${name}).`);
    };
    // The whole file in memory: for text and small files.
    entry.read = () => {
      sizesPossible();
      const data = reader.readAt(dataStart(), compressedSize);
      const out = method === 0 ? data : zlib.inflateRawSync(data, { maxOutputLength: Math.max(1, size) });
      if (out.length !== size) throw fail(400, `The zip file is damaged (${name}).`);
      return out;
    };
    // The file unpacked to `destination` as a stream, for large files. It
    // stops at the size the zip declares, so a lying entry cannot grow.
    entry.extract = async (destination) => {
      sizesPossible();
      const start = dataStart();
      let written = 0;
      const counter = new Transform({
        transform(chunk, _encoding, done) {
          written += chunk.length;
          done(written > size ? fail(400, `The zip file is damaged (${name}).`) : null, chunk);
        },
      });
      const stages = [reader.stream(start, start + compressedSize)];
      if (method === 8) stages.push(zlib.createInflateRaw());
      stages.push(counter, fs.createWriteStream(destination, { flags: 'wx' }));
      await pipeline(...stages);
      if (written !== size) throw fail(400, `The zip file is damaged (${name}).`);
    };
    entries.push(entry);
  }
  return entries;
}

/* ------------------------------------------------- choosing what to keep -- */

/** If every file sits under one top folder (GitHub archives do), drop it. */
function stripCommonFolder(files) {
  if (files.length === 0) return files;
  const first = files[0].path.split('/')[0];
  const shared = files.every((f) => f.path.includes('/') && f.path.split('/')[0] === first);
  return shared ? files.map((f) => ({ ...f, path: f.path.slice(first.length + 1) })) : files;
}

/**
 * Validate candidate files. Returns { accepted, skipped, otherFiles, cleanup }.
 *
 * A candidate is { path, size, read() } and may also have `diskPath` (a file
 * that stays where it is until the project is made) or `extract(destination)`
 * (unpacks it to a file). accepted: [{ path, size, buffer }] for files held in
 * memory, or [{ path, size, source }] for files that stay on disk (`source` is
 * the file to copy): large figures, and any file once `memoryBudget` bytes are
 * held in memory. skipped: [{ path, reason, kind }] where kind is 'size',
 * 'type' or 'other' (and a size item also has bytes and limit).
 * Call cleanup() when the project is made or the import fails.
 *
 * The files together may not exceed the project limit; the declared sizes are
 * added up before a file is read, so an archive that claims more than it may
 * hold is refused without unpacking it.
 */
export async function selectProjectFiles(candidates, { memoryBytes = IN_MEMORY_BYTES, memoryBudget = importMemoryBudget() } = {}) {
  const visible = stripCommonFolder(candidates.filter((f) => !QUIET_SKIP.test(f.path)));
  const accepted = [];
  const skipped = [];
  const seen = new Set();
  const folders = new Set(); // folders of the files kept so far
  let bytes = 0;
  let held = 0; // bytes of the accepted files held in memory
  let otherFiles = 0;
  let spillDir = null;
  let spilled = 0;
  const cleanup = async () => {
    if (spillDir) await fs.promises.rm(spillDir, { recursive: true, force: true, maxRetries: 3 });
    spillDir = null;
  };

  try {
    for (const file of visible) {
      let shown = file.path;
      const skip = (reason, kind = 'other', extra = {}) => { skipped.push({ path: shown, reason, kind, ...extra }); };
      if (file.problem) { skip(file.problem); continue; }
      const check = validateRelativePath(file.path.normalize('NFC'), { kind: 'file', requireAllowedExtension: false });
      if (!check.ok) { skip(check.error); continue; }
      shown = check.path;
      if (isIgnoredBuildArtifact(check.path)) continue;
      if (!ALLOWED_EXTENSIONS.has(check.extension)) {
        if (NOTABLE_EXTENSIONS.has(check.extension)) skip('file type not supported', 'type');
        else otherFiles += 1;
        continue;
      }
      const key = check.path.toLowerCase(); // Windows and macOS ignore case
      if (seen.has(key)) { skip('duplicate name'); continue; }
      // A file cannot have the name of a folder that holds other files, or sit
      // inside something that is a file.
      const parents = key.split('/').slice(0, -1).map((part, index, parts) => parts.slice(0, index + 1).join('/'));
      if (folders.has(key) || parents.some((parent) => seen.has(parent))) {
        skip('a file and a folder have the same name');
        continue;
      }

      const binary = BINARY_EXTENSIONS.has(check.extension);
      const limit = binary ? FILE_LIMITS.maxBinaryBytes : FILE_LIMITS.maxTextBytes;
      if (file.size > limit) { skip(`larger than ${formatLimit(limit)}`, 'size', { bytes: file.size, limit }); continue; }

      if (accepted.length + 1 > FILE_LIMITS.maxProjectFiles) {
        throw fail(413, `This project has more than ${FILE_LIMITS.maxProjectFiles} files, Folia's limit for one project.`);
      }
      // Counted before the file is read: a total over the limit stops here.
      bytes += file.size;
      if (bytes > FILE_LIMITS.maxProjectBytes) {
        throw fail(413, `This project is larger than ${formatLimit(FILE_LIMITS.maxProjectBytes)}, Folia's limit for one project.`);
      }

      const onDisk = Boolean(file.diskPath || file.extract)
        && ((binary && file.size > memoryBytes) || held + file.size > memoryBudget);
      if (onDisk) {
        // A large figure, or any file once the memory budget is used: on
        // disk, a figure checked by its first bytes only.
        let source = file.diskPath;
        try {
          if (!source) {
            if (!spillDir) {
              fs.mkdirSync(importTempDir, { recursive: true });
              spillDir = fs.mkdtempSync(path.join(importTempDir, 'unpack-'));
            }
            source = path.join(spillDir, String(spilled += 1));
            await file.extract(source);
          }
        } catch (e) { bytes -= file.size; skip(e.message); continue; }
        const contentError = validateFileOnDisk(source, check.extension);
        if (contentError) { bytes -= file.size; skip(contentError); continue; }
        accepted.push({ path: check.path, size: file.size, source });
      } else {
        let buffer;
        try { buffer = file.read(); } catch (e) { bytes -= file.size; skip(e.message); continue; }
        const contentError = validateFileBuffer(buffer, check.extension);
        if (contentError) { bytes -= file.size; skip(contentError); continue; }
        held += buffer.length;
        accepted.push({ path: check.path, size: buffer.length, buffer });
      }
      seen.add(key);
      for (const parent of parents) folders.add(parent);
    }
  } catch (error) {
    await cleanup();
    throw error;
  }
  return { accepted, skipped, otherFiles, cleanup };
}

const stripComments = (text) => text.replace(/(^|[^\\])%.*$/gm, '$1');

// A selected file's text: held in memory, or read back from disk (a text
// file is at most the text limit, a few MB).
const textOf = (file) => (file.buffer || fs.readFileSync(file.source)).toString('utf8');

/** The .tex file that is a whole document: prefer main.tex, then the shallowest. */
export function detectMainFile(files) {
  const docs = files.filter((f) => /\.tex$/i.test(f.path)).map((f) => {
    const text = stripComments(textOf(f));
    return { path: f.path, isDocument: /\\documentclass/.test(text) && /\\begin\s*\{document\}/.test(text) };
  });
  const rank = (f) => [
    f.isDocument ? 0 : 1,
    /^main\.tex$/i.test(path.basename(f.path)) ? 0 : 1,
    f.path.split('/').length,
    f.path.length,
  ];
  docs.sort((a, b) => {
    const ra = rank(a); const rb = rank(b);
    for (let i = 0; i < ra.length; i += 1) if (ra[i] !== rb[i]) return ra[i] - rb[i];
    return a.path.localeCompare(b.path);
  });
  return docs[0]?.path || null;
}

/**
 * The most likely main document among a project folder's .tex files (as
 * detectMainFile ranks them), or null when there is none. Hidden folders and
 * node_modules are skipped; at most 500 files and 256 KB of each are read.
 */
export function chooseMainFile(root) {
  const files = [];
  const walk = (dir, rel, depth) => {
    if (depth > 8 || files.length >= 500) return;
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if(dir===root&&isAIPath(root,entry.name))continue;
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const relPath = rel ? `${rel}/${entry.name}` : entry.name;
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(abs, relPath, depth + 1);
      else if (entry.isFile() && /\.tex$/i.test(entry.name) && files.length < 500) {
        try {
          const fd = fs.openSync(abs, 'r');
          const buffer = Buffer.alloc(256 * 1024);
          const length = fs.readSync(fd, buffer, 0, buffer.length, 0);
          fs.closeSync(fd);
          files.push({ path: relPath, buffer: buffer.subarray(0, length) });
        } catch { /* unreadable: not a candidate */ }
      }
    }
  };
  walk(root, '', 0);
  return detectMainFile(files);
}

/** "% !TEX program = xelatex", or fontspec-style packages, choose the engine. */
export function detectCompiler(files, mainFile) {
  const main = files.find((f) => f.path === mainFile);
  if (!main) return 'pdflatex';
  const text = textOf(main);
  const magic = text.match(/^\s*%\s*!\s*TEX\s+(?:TS-)?program\s*=\s*(\w+)/im);
  if (magic && COMPILERS.includes(magic[1].toLowerCase())) return magic[1].toLowerCase();
  const body = stripComments(text);
  if (/\\usepackage(\[[^\]]*\])?\{[^}]*\b(fontspec|unicode-math|polyglossia|xeCJK)\b/.test(body)) {
    return /\\directlua|luacode/.test(body) ? 'lualatex' : 'xelatex';
  }
  if (/\\directlua|\\usepackage(\[[^\]]*\])?\{[^}]*\bluacode\b/.test(body)) return 'lualatex';
  return 'pdflatex';
}

/* --------------------------------------------------- creating a project -- */

async function createProject({ name, compiler, description, accepted, skipped, otherFiles = 0, location = null }) {
  if (accepted.length === 0) {
    throw fail(400, skipped.length
      ? `Nothing could be imported. ${skipped.slice(0, 5).map((s) => `${s.path}: ${s.reason}`).join('; ')}`
      : 'There are no files to import.', { skipped });
  }
  const mainFile = detectMainFile(accepted);
  if (!mainFile) throw fail(400, 'There is no .tex file to import.', { skipped });
  const engine = compiler || 'auto';
  if (!COMPILERS.includes(engine)) throw fail(400, 'Unknown compiler');
  const projectName = String(name || '').trim().slice(0, 200) || 'Imported project';

  const id = uuidv4();
  // Optional folder chosen by the user: the files are kept there.
  const folder = createProjectFolder(location, projectName);
  try {
    db.prepare('INSERT INTO projects (id, name, description, main_file, compiler, location) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, projectName, description || '', mainFile, engine, folder);
    if (folder) registerProjectLocation(id, folder);
    fs.mkdirSync(projectPath(id), { recursive: true });
    const insertFile = db.prepare('INSERT INTO files (id, project_id, path, type, size_bytes) VALUES (?, ?, ?, ?, ?)');
    for (const file of accepted) {
      const target = resolveInProject(id, file.path);
      if (!target) throw fail(400, `Invalid path: ${file.path}`);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      if (file.source) fs.copyFileSync(file.source, target, fs.constants.COPYFILE_EXCL); // large file: copied, not loaded
      else fs.writeFileSync(target, file.buffer, { flag: 'wx' });
      insertFile.run(uuidv4(), id, file.path, getFileType(path.basename(file.path)), file.size);
    }
    await ensureProjectHistory(id); // first checkpoint holds the imported files
  } catch (error) {
    try {
      db.prepare('DELETE FROM files WHERE project_id = ?').run(id);
      db.prepare('DELETE FROM projects WHERE id = ?').run(id);
      if (folder) discardProjectFolder(id, folder);
      else fs.rmSync(projectPath(id), { recursive: true, force: true });
      await removeProjectHistory(id);
    } catch { /* keep the original error */ }
    throw error;
  }
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  return { project, imported: accepted.length, skipped, otherFiles, mainFile, compiler: engine };
}

const baseName = (fileName) => path.basename(String(fileName || '')).replace(/\.(zip|tex)$/i, '').replace(/[-_]+/g, ' ').trim();

/**
 * A .zip archive or a single .tex file: given as `filePath` (a file on disk,
 * read in pieces; use this for anything large) or as `buffer`.
 */
export async function importUpload({ fileName, buffer, filePath, name, compiler, location }) {
  const lower = String(fileName || '').toLowerCase();
  let candidates;
  if (lower.endsWith('.zip')) {
    candidates = readZipEntries(filePath ? { filePath } : buffer);
  } else if (lower.endsWith('.tex')) {
    const size = filePath ? fs.statSync(filePath).size : buffer.length;
    candidates = [{ path: path.basename(fileName), size, read: () => buffer || fs.readFileSync(filePath) }];
  } else {
    throw fail(400, 'Choose a .zip file (or a single .tex file).');
  }
  const selected = await selectProjectFiles(candidates);
  try {
    return await createProject({ name: name || baseName(fileName), compiler, location, ...selected });
  } finally {
    await selected.cleanup();
  }
}


export async function importDirectory(source,location=''){
  const candidates=[];
  function collect(parent,depth){
    if(depth>30)throw fail(400,'Too many nested folders.');
    for(const entry of fs.readdirSync(parent,{withFileTypes:true})){
      if(reserved(entry.name)||entry.isSymbolicLink())continue;
      const file=path.join(parent,entry.name);
      if(entry.isDirectory())collect(file,depth+1);
      else if(entry.isFile()){
        const stat=fs.lstatSync(file);
        if(stat.nlink>1)continue;
        const rel=path.relative(source,file);
        candidates.push({path:'import/'+rel,diskPath:file,size:stat.size,read:()=>fs.readFileSync(file)});
        if(candidates.length>12000)throw fail(400,'Choose a smaller project directory.');
      }
    }
  }
  collect(source,0);
  const selected=await selectProjectFiles(candidates);
  try{return await createProject({name:path.basename(source),compiler:'auto',location,...selected});}
  finally{await selected.cleanup();}
}
